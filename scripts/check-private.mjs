import { edition } from './enrichment.mjs'
import { DatabaseSync } from 'node:sqlite'
import { globSync, readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { prepare } from './preview-index.mjs'
const root = process.env.RDC_REHEARSAL === '1' ? 'private/rehearsal' : 'private'
const json = (file) =>
  JSON.parse(readFileSync(root + '/' + file + '.json', 'utf8'))
const snapshot = json('current')
const raw = readFileSync(
  process.argv[2] ||
    '../RDC - Kamtapuri - English Dictionary/merged/expanded.jsonl',
)
assert.equal(createHash('sha256').update(raw).digest('hex'), snapshot.sha256)
const source = raw.toString('utf8').trim().split(/\r?\n/).map(JSON.parse)
const { active, options } = edition(
  source,
  existsSync(root + '/options.json') ? json('options') : {},
)
const { entries, terms, held } = prepare(source, json('ids'), options, active)
assert.equal(
  createHash('sha256')
    .update(JSON.stringify([entries, terms, held]))
    .digest('hex'),
  snapshot.indexHash,
)
const buildPath = root + '/' + snapshot.build + '/'
if (existsSync(buildPath + 'source.jsonl')) {
  assert.deepEqual(readFileSync(buildPath + 'source.jsonl'), raw)
  const metadata = JSON.parse(readFileSync(buildPath + 'edition.json', 'utf8'))
  assert.equal(metadata.indexHash, snapshot.indexHash)
  assert.equal(
    metadata.senses,
    source.reduce((n, r) => n + r.senses.length, 0),
  )
}
let checked = false
for (const path of globSync(
  root + '/' + snapshot.build + '/v3/d1/**/*.sqlite',
)) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    if (
      !db
        .prepare("SELECT name FROM sqlite_master WHERE name='release_info'")
        .get()
    )
      continue
    assert.equal(
      db.prepare('SELECT release FROM release_info').get().release,
      snapshot.release,
    )
    assert.equal(db.prepare('PRAGMA quick_check').get().quick_check, 'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
    for (const [table, expected] of [
      ['entry', entries],
      ['term', terms],
      ['held', held],
    ]) {
      const keys = new Set(expected.map((row) => JSON.stringify(row)))
      assert.equal(keys.size, expected.length)
      for (const row of db.prepare('SELECT * FROM ' + table).iterate())
        assert.ok(
          keys.delete(JSON.stringify(Object.values(row))),
          'Unexpected row in ' + table,
        )
      assert.equal(keys.size, 0, 'Missing rows in ' + table)
    }
    assert.equal(entries.length + held.length, source.length)
    console.log({
      records: source.length,
      entries: entries.length,
      held: held.length,
      terms: terms.length,
      path,
    })
    checked = true
  } finally {
    db.close()
  }
}
assert.ok(checked, 'Private database missing')
