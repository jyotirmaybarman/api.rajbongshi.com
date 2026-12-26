import { snapshot, pack, hash, columns } from './compact.mjs'
import { plan, inventory } from './delta.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { lookup } from '../src/search.ts'

const read = (p) => JSON.parse(readFileSync('private/' + p + '.json'))
const full = snapshot()
const approval = read('publication')
assert.equal(approval.snapshot, full.release)
assert.equal(approval.sha256, full.m.sha256)
assert.ok(
  approval.reviewer &&
    approval.timestamp &&
    approval.rightsConfirmed === true &&
    approval.workingEdition === true,
)
for (const file of ['compact-tested', 'compact-remote'])
  assert.equal(read(file).release, full.release)
const source = readFileSync(
  '../RDC - Kamtapuri - English Dictionary/merged/expanded.jsonl',
)
assert.equal(createHash('sha256').update(source).digest('hex'), approval.sha256)
const ids = read('ids')
const excluded = source
  .toString()
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((x) => ['p0637-e001', 'p0756-e019'].includes(x.workflow.locator))
  .map((x) => ids[x.id])
assert.equal(new Set(excluded).size, 2)
const entry = full.tables.entry.filter((x) => !excluded.includes(x.id))
assert.equal(entry.length, approval.count)
assert.deepEqual(
  entry.map((x) => x.id),
  approval.allowlist,
)
const temp = new DatabaseSync(':memory:')
temp.exec('CREATE TABLE term(language,kind,key,entry_id,ordinal); BEGIN')
const insert = temp.prepare('INSERT INTO term VALUES(?,?,?,?,?)')
for (const row of full.db.prepare('select * from term').iterate())
  if (!excluded.includes(row.entry_id)) insert.run(...Object.values(row))
temp.exec('COMMIT')
const search_page = pack(temp)
for (const row of search_page)
  row.digest = hash(columns.search_page.map((k) => row[k]))
const release =
  'public-' +
  hash({
    format: 'compact-v1',
    source: approval.sha256,
    entries: entry.map((x) => x.digest),
    pages: search_page.map((x) => x.digest),
  })
const db = new DatabaseSync(':memory:')
db.exec(plan(full).sql)
const delta = plan(
  { tables: { entry, search_page }, release },
  inventory(db),
  full.release,
)
assert.ok(delta.writes + delta.deletes < 1000)
db.exec(delta.sql)
assert.equal(db.prepare('pragma integrity_check').get().integrity_check, 'ok')
assert.equal(
  db
    .prepare(
      'SELECT count(*) n FROM entry WHERE parent IS NOT NULL AND parent NOT IN (SELECT id FROM entry)',
    )
    .get().n,
  0,
)
const binding = {
  prepare: (sql) => ({
    bind: (...args) => ({
      all: async () => ({ results: db.prepare(sql).all(...args) }),
    }),
  }),
}
for (const q of ['hello', 'poor', 'very poor', 'sad', 'দণ্ডবত']) {
  const result = await lookup(binding, 'search', q, 'auto', false, release)
  assert.ok(result.items.length)
  console.log(q, result.items[0].headword)
}
writeFileSync('private/promote.sql', delta.sql)
writeFileSync(
  'private/release.json',
  JSON.stringify({ release, prior: full.release, inventory: inventory(db) }),
)
console.log({ release, writes: delta.writes, deletes: delta.deletes })
