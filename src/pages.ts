import { sql } from 'drizzle-orm'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
type Hit = { entry_id: string; ordinal: number }
type Page = {
  stream: string
  hi: string
  part: number
  payload: string
  target: string
}
export async function readPages(db: DrizzleD1Database, q: string) {
  const joined = q.replace(/\s+/gu, '')
  const queries = ['exact', 'equivalent'].map(
    (stream) =>
      sql`SELECT stream,hi,part,payload,${q} AS target FROM (SELECT stream,hi,lo,part,payload FROM search_page WHERE stream=${stream} AND hi>=${q} ORDER BY hi,part LIMIT 2) WHERE lo<${q + String.fromCodePoint(0x10ffff)}`,
  )
  // Keep compound SELECTs small on D1. The joined form only needs joined hits.
  function other(k: string) {
    const queries = []
    queries.push(
      sql`SELECT stream,hi,part,payload,${k} AS target FROM search_page WHERE stream='other' AND hi=${k}`,
    )
    queries.push(
      sql`SELECT stream,hi,part,payload,${k} AS target FROM (SELECT * FROM search_page WHERE stream='other' AND hi>${k} ORDER BY hi,part LIMIT 1) WHERE lo<=${k}`,
    )
    return queries
  }
  queries.push(...other(q))
  const rows = await db.all<Page>(
    sql`${sql.join(queries, sql` UNION ALL `)} ORDER BY stream,hi,part`,
  )
  if (joined !== q) {
    rows.push(
      ...(await db.all<Page>(
        sql`${sql.join(other(joined), sql` UNION ALL `)} ORDER BY stream,hi,part`,
      )),
    )
  }
  const hits = new Map<string, Hit[]>()
  function add(key: string, hit: Hit) {
    let list = hits.get(key)
    if (!list) hits.set(key, (list = []))
    if (list.length < 20) list.push(hit)
  }
  for (const row of rows) {
    const data = JSON.parse(row.payload)
    const prefix = row.stream !== 'other'
    const words = prefix
      ? Object.keys(data)
          .filter(
            (k) => k.startsWith(q) && k !== q + String.fromCodePoint(0x10ffff),
          )
          .sort()
      : [row.target]
    for (const word of words) {
      if (!Object.hasOwn(data, word)) continue
      for (const value of data[word].split(',')) {
        const [lang, kind, entry_id, ord] = value.split(':')
        const hit = { entry_id, ordinal: Number(ord) }
        if (prefix) add(lang + ':prefix', hit)
        if (word === (kind === 'joined' ? joined : q))
          add(lang + ':' + kind, hit)
      }
    }
  }
  return hits
}
