import { DatabaseSync } from 'node:sqlite'
import { lookup } from '../src/search.ts'
import { pack, snapshot, hash } from './compact.mjs'
import { plan, inventory } from './delta.mjs'
import assert from 'node:assert/strict'
const full = snapshot()
const old = full.db
const db = new DatabaseSync(':memory:')
const initial = plan(full)
db.exec(initial.sql)
assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
assert.equal(plan(full, inventory(db), full.release).sql, '')
assert.equal(
  db
    .prepare(
      'SELECT count(*) n FROM entry e WHERE parent IS NOT NULL AND NOT EXISTS(SELECT 1 FROM entry WHERE id=e.parent)',
    )
    .get().n,
  0,
)
const expected = new Set()
for (const t of old.prepare('select * from term').iterate())
  expected.add(JSON.stringify(Object.values(t)))
for (const { payload } of db
  .prepare('SELECT payload FROM search_page')
  .iterate()) {
  for (const [key, values] of Object.entries(JSON.parse(payload)))
    for (const v of values.split(',')) {
      const [lang, kind, id, n] = v.split(':')
      assert.ok(expected.delete(JSON.stringify([lang, kind, key, id, +n])))
    }
}
assert.equal(expected.size, 0)
for (const row of db.prepare('SELECT * FROM entry').iterate()) {
  const { digest, ...data } = row
  assert.equal(hash(Object.values(data)), digest)
}
const clone = structuredClone(full.tables)
const removed = clone.entry.pop()
clone.entry[0].display += ' test'
clone.entry[0].digest = hash(Object.values(clone.entry[0]).slice(0, -1))
const fake = { release: 'private-compact-' + '0'.repeat(64), tables: clone }
const delta = plan(fake, inventory(db), full.release)
assert.equal(delta.writes, 1)
assert.equal(delta.deletes, 1)
db.exec(delta.sql)
assert.equal(plan(fake, inventory(db), fake.release).sql, '')
db.exec(plan(full, inventory(db), fake.release).sql)
assert.equal(plan(full, inventory(db), full.release).sql, '')
function adapter(db) {
  const cache = new Map()
  const result = {
    calls: 0,
    prepare(sql) {
      if (!cache.has(sql)) cache.set(sql, db.prepare(sql))
      return {
        bind(...args) {
          return {
            all: async () => {
              result.calls++
              return { results: cache.get(sql).all(...args) }
            },
          }
        },
      }
    },
  }
  return result
}
const a = adapter(old),
  b = adapter(db)
const queries = new Set([
  'hello!',
  'hi',
  'namaskar',
  'ভক্তি',
  'দণ্ডবত',
  'দণ্ডবৎ',
  'poor',
  'very poor',
  'গরিব',
  'sad',
  'i am sad',
  'bhokti',
  'zzzzzzz',
  'দুখী',
  'অতি গরিব',
  'a',
  '◌ঁ',
  '123',
])
let i = 0
for (const { key } of old
  .prepare('SELECT DISTINCT key FROM term ORDER BY key')
  .iterate())
  if (i++ % 101 === 0) {
    queries.add(key)
    queries.add(Array.from(key).slice(0, 2).join(''))
  }
for (const { key } of old
  .prepare('select key from term group by key order by count(*) desc limit 50')
  .iterate())
  queries.add(key)
const times = [[], []]
async function check(action, q, lang) {
  const values = []
  for (const [idx, d] of [a, b].entries()) {
    const start = performance.now()
    const { release, ...result } = await lookup(d, action, q, lang, true)
    times[idx].push(performance.now() - start)
    values.push(result)
  }
  assert.deepEqual(values[1], values[0], action + ' ' + lang + ' ' + q)
}
for (const q of queries) {
  for (const action of ['search', 'suggest']) await check(action, q, 'auto')
  if (i++ % 12 === 0)
    for (const lang of ['en', 'kam']) await check('search', q, lang)
}
for (const row of full.tables.entry.slice(0, 30))
  await check('detail', row.id, 'auto')
console.log({
  entries: full.tables.entry.length,
  terms: full.m.terms,
  pages: full.tables.search_page.length,
  bytes: Buffer.byteLength(initial.sql),
  checks: times[0].length,
  calls: [a.calls, b.calls],
  latencyMs: times.map((t) => {
    t.sort((a, b) => a - b)
    return {
      median: t[Math.floor(t.length * 0.5)],
      p95: t[Math.floor(t.length * 0.95)],
    }
  }),
})
db.close()
old.close()
