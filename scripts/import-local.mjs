import { edition } from './enrichment.mjs'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  renameSync,
} from 'node:fs'
import { randomUUID, createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { audit, extracted } from './audit.mjs'
import { prepare } from './preview-index.mjs'
import assert from 'node:assert/strict'
const root = process.env.RDC_REHEARSAL === '1' ? 'private/rehearsal' : 'private'
mkdirSync(root, { recursive: true })
const load = (name, fallback) =>
  existsSync(root + '/' + name)
    ? JSON.parse(readFileSync(root + '/' + name, 'utf8'))
    : fallback
function save(name, value) {
  const tmp = root + '/' + randomUUID() + '.tmp'
  writeFileSync(tmp, JSON.stringify(value, null, 2))
  renameSync(tmp, root + '/' + name)
}
const data = readFileSync(
  process.argv[2] ||
    '../RDC - Kamtapuri - English Dictionary/merged/expanded.jsonl',
)
const hash = createHash('sha256').update(data).digest('hex')
const rows = new TextDecoder('utf8', { fatal: true })
  .decode(data)
  .trim()
  .split(/\r?\n/)
  .map(JSON.parse)
const report = audit(rows.map(extracted))
save('consistency.json', { reviewOnly: true, sha256: hash, ...report })
if (
  report.problems.some(
    (p) => p.blocking && !['empty-sense', 'unresolved-form'].includes(p.kind),
  )
)
  throw Error('Structural audit failed. See private/consistency.json')
const ids = Object.assign(Object.create(null), load('ids.json', {}))
for (const row of rows) ids[row.id] ??= randomUUID()
const { active, catalog, review, options } = edition(
  rows,
  load('options.json', {}),
)
const { entries, terms, held } = prepare(rows, ids, options, active)
assert.equal(entries.length + held.length, rows.length)
assert.ok(entries.length)
save('ids.json', ids)
const build = randomUUID()
const state = resolve(root, build, 'v3')
const binding = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
  .d1_databases[0]
assert.equal(binding.database_id, '00000000-0000-4000-8000-000000000000')
const mf = new Miniflare(
  convertV4MiniflareOptions({
    resourcePersistencePath: state,
    modules: true,
    script: '',
    d1Databases: { DB: binding.database_id },
    host: '127.0.0.1',
  }),
)
const indexHash = createHash('sha256')
  .update(JSON.stringify([entries, terms, held]))
  .digest('hex')
const release = 'private-' + indexHash.slice(0, 24)
const summary = {
  build,
  release,
  sha256: hash,
  indexHash,
  source: rows.length,
  senses: active.size,
  headwordRomanEntries: entries.filter((e) =>
    JSON.parse(e[5]).some((s) => s.rdc?.roman),
  ).length,
  definitionRomanSenses: [...active.values()].filter((x) => x.nativeRoman)
    .length,
  nativeSpellingGaps: catalog.filter(
    (r) => !r.archived && r.anchor[2] && !active.get(r.source)?.nativeRoman,
  ).length,
  entriesWithAdditions: entries.filter((e) =>
    JSON.parse(e[5]).some((s) => s.rdc),
  ).length,
  suggestionsPending: catalog.filter(
    (r) => !r.archived && !r.reviewed && r.suggestions?.length,
  ).length,
  enriched: [...active.values()].filter((x) => Object.keys(x).length).length,
  review: review.length,
  searchable: entries.length,
  terms: terms.length,
  held: held.length,
}
console.log(summary)
try {
  const db = await mf.getD1Database('DB')
  const schema = readFileSync('migrations/0001_dictionary.sql', 'utf8')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
  schema.push(
    'CREATE TABLE held(id TEXT PRIMARY KEY, display TEXT, reason TEXT, senses TEXT)',
  )
  await db.batch(schema.map((s) => db.prepare(s)))
  async function insert(table, records) {
    if (!records.length) return
    const cols = records[0]
      .map((_, i) => "json_extract(value,'$[" + i + "]')")
      .join(',')
    const statement = db.prepare(
      'INSERT INTO ' + table + ' SELECT ' + cols + ' FROM json_each(?)',
    )
    for (let i = 0; i < records.length; i += 1000) {
      const batch = []
      for (let j = i; j < Math.min(i + 1000, records.length); j += 50)
        batch.push(statement.bind(JSON.stringify(records.slice(j, j + 50))))
      await db.batch(batch)
    }
  }
  let pending = entries
  const done = new Set()
  while (pending.length) {
    const ready = pending.filter((e) => !e[6] || done.has(e[6]))
    assert.ok(ready.length, 'Parent dependency cycle')
    await insert('entry', ready)
    for (const e of ready) done.add(e[0])
    pending = pending.filter((e) => !done.has(e[0]))
  }
  await insert('held', held)
  await insert('term', terms)
  for (const [table, expected] of [
    ['entry', entries.length],
    ['held', held.length],
    ['term', terms.length],
  ]) {
    assert.equal(
      await db.prepare('SELECT count(*) AS n FROM ' + table).first('n'),
      expected,
    )
  }
  for (const query of [
    "SELECT id FROM entry EXCEPT SELECT entry_id FROM term WHERE language='kam' AND kind='exact' LIMIT 1",
    'SELECT 1 FROM term t JOIN entry e ON e.id=t.entry_id WHERE ordinal<0 OR ordinal>=json_array_length(e.senses) LIMIT 1',
    'PRAGMA foreign_key_check',
  ]) {
    assert.equal(
      await db.prepare(query).first(),
      null,
      'Database validation failed: ' + query,
    )
  }
  await db.prepare('INSERT INTO release_info VALUES(1,?)').bind(release).run()
} finally {
  await mf.dispose()
}
save(build + '/edition.json', { ...summary, review })
writeFileSync(root + '/' + build + '/source.jsonl', data)
save(build + '/ids.json', ids)
save(build + '/options.json', options)
writeFileSync(
  root + '/' + build + '/rdc.jsonl',
  catalog.map((r) => JSON.stringify(r)).join('\n') + '\n',
)
save('current.json', summary)
console.log('Validated private build. Restart the private Worker to select it.')
