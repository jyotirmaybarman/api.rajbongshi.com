import { readPages } from './pages.ts'
import { drizzle } from 'drizzle-orm/d1'
import { sql } from 'drizzle-orm'

type Row = {
  id: string
  display: string
  homograph: string | null
  variants: string
  pronunciation: string | null
  senses: string
  parent: string | null
}
const summary = (r: Row) => ({
  id: r.id,
  headword: r.display,
  homograph: r.homograph,
})
function senses(r: Row) {
  return JSON.parse(r.senses).map(
    ({ english, native, grammar, rdc }: Record<string, unknown>) => ({
      ...(rdc ? { rdc } : {}),
      english,
      native,
      grammar,
    }),
  )
}
export const segments = new Intl.Segmenter('bn', { granularity: 'grapheme' })
export async function lookup(
  binding: D1Database,
  action: string,
  q: string,
  direction: string,
  local = false,
  expectedRelease?: string,
) {
  const db = drizzle(binding)
  const info = await db.get<{ release: string; format?: string }>(
    sql`SELECT * FROM release_info WHERE id=1`,
  )
  const release = info?.release
  if (!release) throw Error('No active release')
  const privateBuild = release.startsWith('private-')
  if (privateBuild && !local) throw Error('Private release')
  const published =
    /^public-[a-f0-9]{64}$/.test(release) && release === expectedRelease
  if (!local && !published) throw Error('Unconfigured or mismatched release')
  const enhanced = privateBuild || published
  const find = (id: string) =>
    db.get<Row>(sql`SELECT * FROM entry WHERE id=${id}`)
  if (action === 'detail') {
    const r = await find(q)
    if (!r) return null
    const parent = r.parent ? await find(r.parent) : null
    return {
      release,
      entry: {
        ...summary(r),
        variants: JSON.parse(r.variants),
        pronunciation: r.pronunciation,
        senses: senses(r),
        parent: parent ? summary(parent) : null,
      },
    }
  }
  if (enhanced && direction !== 'kam' && /^[a-z]/i.test(q))
    q = q.replace(/[!?.]+$/, '').trim()
  const suggest = action === 'suggest',
    limit = suggest ? 5 : 10
  const many = Array.from(segments.segment(q)).length > 1
  const hits = new Map<string, { match: string; ordinal: number }>()
  const probes = [
    ['kam', 'exact'],
    ['kam', 'joined'],
    ['kam', 'variant'],
    ...(enhanced ? [['en', 'preferred']] : []),
    ['en', 'equivalent'],
    ...(enhanced
      ? [
          ['en', 'alternative'],
          ['en', 'conversation'],
          ['en', 'form'],
          ['en', 'roman'],
          ['en', 'nativeRoman'],
        ]
      : []),
    ...(enhanced ? [['kam', 'native']] : []),
    ['kam', 'pronunciation'],
    ['kam', 'prefix'],
    ['en', 'prefix'],
    ['kam', 'component'],
    ...(enhanced ? [['en', 'phrase']] : []),
    ['en', 'token'],
    ...(enhanced
      ? [
          ['kam', 'nativeToken'],
          ['kam', 'related'],
          ['en', 'related'],
        ]
      : []),
  ]
  async function probe(q: string) {
    const pages = info?.format === 'compact-v1' ? await readPages(db, q) : null
    for (const [lang, match] of probes) {
      if (
        (direction !== 'auto' &&
          direction !== lang &&
          match !== 'roman' &&
          match !== 'nativeRoman') ||
        (!many &&
          !['exact', 'equivalent', 'native', 'nativeToken'].includes(match)) ||
        (suggest &&
          ['token', 'related', 'phrase', 'nativeToken'].includes(match))
      )
        continue
      const prefix = match === 'prefix'
      // A short greeting such as “hi” must not fill the results with “high…”.
      if (
        (prefix || match === 'nativeRoman') &&
        !suggest &&
        [...hits.values()].some((h) => h.match === 'conversation')
      )
        continue
      const kind = prefix ? (lang === 'kam' ? 'exact' : 'equivalent') : match
      const key = match === 'joined' ? q.replace(/\s+/gu, '') : q
      const range = prefix
        ? sql`key >= ${key} AND key < ${key + String.fromCodePoint(0x10ffff)}`
        : sql`key=${key}`
      const found = pages
        ? pages.get(lang + ':' + match) || []
        : await db.all<{
            entry_id: string
            ordinal: number
          }>(sql`SELECT entry_id,ordinal FROM term
      WHERE language=${lang} AND kind=${kind} AND ${range} ORDER BY key,entry_id,ordinal LIMIT 20`)
      for (const hit of found)
        if (!hits.has(hit.entry_id))
          hits.set(hit.entry_id, { match, ordinal: hit.ordinal })
      if (hits.size >= limit) break
    }
  }
  await probe(q)
  // Search the complete phrase first. Never drop a negation or intensity modifier.
  let fragment: string | undefined
  if (enhanced && !suggest && !hits.size && direction !== 'kam') {
    const tail = q.match(
      /^(?:i am|i'm|i feel|we are|they are|he is|she is|it is|you are) ([a-z -]+)$/,
    )?.[1]
    if (tail && !/\b(?:not|never|no)\b/.test(tail)) {
      fragment = tail
      await probe(tail)
    }
  }
  if (!hits.size) return { release, items: [] }
  const selection = sql.join(
    [...hits.keys()].map((id) => sql`${id}`),
    sql`,`,
  )
  const fields = suggest
    ? sql`id,display,homograph`
    : sql`id,display,homograph,senses`
  const rows = await db.all<Row>(
    sql`SELECT ${fields} FROM entry WHERE id IN (${selection})`,
  )
  const rank = (r: Row) =>
    probes.findIndex((p) => p[1] === hits.get(r.id)!.match)
  const items = rows
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        a.display.length - b.display.length ||
        a.id.localeCompare(b.id),
    )
    .slice(0, limit)
    .map((r) => {
      const { match: kind, ordinal } = hits.get(r.id)!
      const match =
        kind === 'nativeToken'
          ? 'native'
          : kind === 'preferred'
            ? 'equivalent'
            : kind === 'phrase'
              ? 'token'
              : kind
      if (suggest)
        return [
          'prefix',
          'component',
          'pronunciation',
          'nativeRoman',
          'native',
        ].includes(match)
          ? { ...summary(r), related: true }
          : summary(r)
      const gloss = senses(r)[ordinal]?.english as string | undefined
      return {
        ...summary(r),
        ...(match === 'component'
          ? { match: 'variant', component: true }
          : { match }),
        ...(fragment ? { match: 'sentence', fragment } : {}),
        gloss: gloss
          ? Array.from(segments.segment(gloss), (s) => s.segment)
              .slice(0, 160)
              .join('')
          : null,
      }
    })
  return { release, items }
}
