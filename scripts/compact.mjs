import { createHash } from 'node:crypto'
import { readFileSync, globSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
export const schema = readFileSync(
  new URL('./compact-schema.sql', import.meta.url),
  'utf8',
)
export const hash = (x) =>
  createHash('sha256').update(JSON.stringify(x)).digest('hex')
export const columns = {
  entry: [
    'id',
    'display',
    'homograph',
    'pronunciation',
    'variants',
    'senses',
    'parent',
  ],
  search_page: ['stream', 'lo', 'hi', 'part', 'payload'],
}
export const keys = { entry: ['id'], search_page: ['stream', 'hi', 'part'] }
export const keyOf = (table, r) => JSON.stringify(keys[table].map((k) => r[k]))
export function pack(db) {
  const pages = []
  // SQL binary ordering, also used by the Worker. Only the two prefix
  // streams need forward scans. The other probes share the same key.
  for (const stream of ['exact', 'equivalent', 'other']) {
    const condition =
      stream === 'other'
        ? "kind NOT IN ('exact','equivalent')"
        : "kind='" + stream + "'"
    let payload = Object.create(null),
      bytes = 2,
      lo = '',
      hi = '',
      part = 0,
      count = 0
    function flush() {
      if (!count) return
      const json = JSON.stringify(payload)
      assert.ok(Buffer.byteLength(json) <= 16384)
      pages.push({ stream, lo, hi, part, payload: json })
      payload = Object.create(null)
      bytes = 2
      count = 0
    }
    for (const r of db
      .prepare(
        'SELECT * FROM term WHERE ' +
          condition +
          ' ORDER BY key,language,kind,entry_id,ordinal',
      )
      .iterate()) {
      const v = [r.language, r.kind, r.entry_id, r.ordinal].join(':')
      const k = r.key
      const size = Buffer.byteLength(JSON.stringify(k)) + v.length + 6
      // Content-dependent boundaries stop edits from shifting every later page.
      if (
        count &&
        ((bytes + size > 4096 && (stream === 'other' || count >= 20)) ||
          (k !== hi && count >= 24 && parseInt(hash(k).slice(0, 2), 16) < 4))
      )
        flush()
      if (!count) {
        lo = k
        part = k === hi ? part + 1 : 0
      } else if (k !== hi) part = 0
      bytes += payload[k] ? v.length + 1 : size
      payload[k] = payload[k] ? payload[k] + ',' + v : v
      hi = k
      count++
    }
    flush()
  }
  return pages
}
export function snapshot() {
  const m = JSON.parse(readFileSync('private/current.json'))
  const paths = globSync('private/' + m.build + '/v3/d1/**/*.sqlite').filter(
    (p) => !p.endsWith('metadata.sqlite'),
  )
  assert.equal(paths.length, 1)
  const db = new DatabaseSync(paths[0], { readOnly: true })
  assert.equal(
    db.prepare('SELECT release FROM release_info').get().release,
    m.release,
  )
  assert.match(m.release, /^private-/)
  const entry = db
    .prepare(
      'SELECT id,display,homograph,pronunciation,variants,senses,parent FROM entry ORDER BY id',
    )
    .all()
  const search_page = pack(db)
  assert.equal(entry.length, m.searchable)
  const tables = { entry, search_page }
  for (const [table, rows] of Object.entries(tables))
    for (const row of rows) row.digest = hash(columns[table].map((k) => row[k]))
  const release =
    'private-compact-' +
    hash([entry.map((x) => x.digest), search_page.map((x) => x.digest)])
  return { tables, release, db, m }
}
