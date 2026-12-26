import { withRoman } from './roman.mjs'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { normalizeKey } from '../src/normalize.ts'
import { generate } from './english.mjs'
import { meanings } from './preview-index.mjs'
export const merged = resolve('../RDC - Kamtapuri - English Dictionary/merged')
export const catalogPath = resolve(
  process.env.RDC_CATALOG || merged + '/rdc.jsonl',
)
export const kinds = ['alternative', 'conversation', 'form', 'related', 'roman']
export function readCatalog(path = catalogPath) {
  if (!existsSync(path)) throw Error('Missing RDC catalog: ' + path)
  return readFileSync(path, 'utf8').trim().split(/\r?\n/).map(JSON.parse)
}
function group(list, key) {
  const map = new Map()
  for (const item of list) {
    const k = key(item)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(item)
  }
  return map
}
export function reconcile(
  rows,
  previous,
  generate = () => ({ form: [], suggestions: [] }),
) {
  const current = rows.flatMap((r) =>
    r.senses.map((s) => ({
      source: s.id,
      entry: r.id,
      anchor: [
        r.expanded_form || r.headword.original,
        r.headword.homograph_number ?? null,
        s.definition_original || null,
        s.english_original || null,
        s.grammar?.original || r.grammar?.original || null,
      ],
    })),
  )
  const sig = (x) =>
    JSON.stringify(
      x.anchor.map((v) => (typeof v === 'string' ? normalizeKey(v) : v)),
    )
  const unique = (items, key) => {
    const m = new Map(items.map((item) => [item[key], item]))
    if (m.size !== items.length || [...m.keys()].some((k) => !k))
      throw Error('Invalid or duplicate ' + key)
    return m
  }
  unique(current, 'source')
  const old = unique(previous, 'id')
  const byId = unique(
    previous.filter((x) => !x.archived),
    'source',
  )
  const before = group(previous, sig),
    after = group(current, sig)
  const used = new Set(),
    active = new Map(),
    catalog = [],
    review = []
  const reserved = new Set(current.map((x) => x.source))
  const byWord = group(current, (x) => x.anchor[0])
  for (const item of current) {
    const signature = sig(item)
    const direct = byId.get(item.source)
    const candidates = before.get(signature) || []
    const fallback =
      candidates.length === 1 &&
      after.get(signature).length === 1 &&
      !reserved.has(candidates[0].source)
        ? candidates[0]
        : null
    const prior =
      direct && sig(direct) === signature ? direct : !direct ? fallback : null
    let record
    if (prior && !used.has(prior.id)) {
      used.add(prior.id)
      record = { ...prior, ...item, archived: false }
    } else {
      let id = item.source
      while (old.has(id)) id += '-new'
      record = { id, ...item, ...generate(item.anchor) }
      if (previous.length)
        review.push({
          reason: direct ? 'changed' : candidates.length ? 'ambiguous' : 'new',
          id,
          source: item.source,
        })
    }
    record = withRoman(record)
    catalog.push(record)
    const original = new Set(meanings(item.anchor[3]))
    const additions = {}
    for (const kind of kinds) {
      const list = record[kind] ?? []
      if (!Array.isArray(list))
        throw Error('Invalid ' + kind + ' list ' + record.id)
      const terms = []
      for (const raw of list) {
        if (typeof raw !== 'string' || /[\p{Cc}*%_?]/u.test(raw))
          throw Error('Invalid term ' + record.id)
        const term = normalizeKey(raw)
        if (!/[a-z]/.test(term) || [...term].length > 64)
          throw Error('Invalid English term ' + record.id)
        if (kind !== 'roman' && original.has(term)) continue
        terms.push(term)
        original.add(term)
      }
      if (terms.length) additions[kind] = terms
    }
    if (record.nativeRoman?.length) {
      for (const term of record.nativeRoman) {
        if (
          !term.word ||
          !item.anchor[2]?.normalize().includes(term.word.normalize()) ||
          !Array.isArray(term.spellings) ||
          term.spellings.some(
            (v) =>
              typeof v !== 'string' || !/^[a-z]+(?:[ '-]+[a-z]+)*$/i.test(v),
          )
        )
          throw Error('Invalid definition spelling ' + record.id)
      }
      additions.nativeRoman = record.nativeRoman.filter(
        (x) => x.spellings.length,
      )
      if (!additions.nativeRoman.length) delete additions.nativeRoman
    }
    if (record.autoRoman && additions.roman) additions.autoRoman = true
    active.set(item.source, additions)
  }
  for (const record of previous)
    if (!used.has(record.id)) {
      catalog.push({ ...record, archived: true })
      review.push({
        reason:
          reserved.has(record.source) || byWord.has(record.anchor[0])
            ? 'check revision'
            : 'missing or renamed',
        id: record.id,
        anchor: record.anchor,
      })
    }
  unique(catalog, 'id')
  return { active, catalog, review }
}

// Location-based legacy aliases must not follow a page number to a different word.
export function edition(rows, options = {}) {
  let generator
  const result = reconcile(rows, readCatalog(), (anchor) => {
    generator ??= generate(rows)
    return generator(anchor)
  })
  const byWord = group(rows, (r) => r.expanded_form || r.headword.original)
  const entries = Object.create(null)
  for (const [locator, config] of Object.entries(options.entries || {})) {
    const found = byWord.get(config.word) || []
    if (found.length !== 1 || config.senses) {
      result.review.push({ reason: 'check legacy mapping', locator })
      continue
    }
    entries[found[0].workflow.locator] = config
  }
  return { ...result, options: { ...options, entries } }
}
