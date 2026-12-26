import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  globSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { merged, catalogPath, readCatalog } from './enrichment.mjs'

const dir = 'private/rehearsal'
mkdirSync(dir, { recursive: true })
const initial = readFileSync('private/current.json', 'utf8')
const edits = readFileSync(catalogPath, 'utf8')
const baseline = readCatalog()
const rows = readFileSync(merged + '/expanded.jsonl', 'utf8')
  .trim()
  .split(/\r?\n/)
  .map(JSON.parse)
const ids = new Map(rows.map((r) => [r.id, randomUUID()]))
const greeting = baseline.find(
  (r) =>
    !r.archived &&
    r.anchor[0] === 'নমস্কার' &&
    r.conversation?.includes('hello'),
)
assert.ok(greeting)
const changed = baseline.find(
  (r) =>
    !r.archived && r.anchor[0] === 'বাবা' && r.conversation?.includes('dad'),
)
assert.ok(changed)
for (const row of rows) {
  row.id = ids.get(row.id)
  if (row.parent_lexeme_id) row.parent_lexeme_id = ids.get(row.parent_lexeme_id)
  row.workflow.locator = 'new-' + row.workflow.locator
  for (const sense of row.senses) {
    if (sense.id === changed.source)
      sense.english_original = 'changed in rehearsal'
    sense.id = randomUUID()
  }
  row.senses.reverse()
}
const file = dir + '/source.jsonl'
writeFileSync(
  file,
  rows
    .reverse()
    .map((x) => JSON.stringify(x))
    .join('\n') + '\n',
)
writeFileSync(
  dir + '/options.json',
  existsSync('private/options.json')
    ? readFileSync('private/options.json')
    : '{}',
)
for (const script of ['import-local', 'check-private']) {
  execFileSync(process.execPath, ['scripts/' + script + '.mjs', file], {
    env: { ...process.env, RDC_REHEARSAL: '1' },
    stdio: 'inherit',
  })
}
const summary = JSON.parse(readFileSync(dir + '/current.json'))
const build = dir + '/' + summary.build
const next = readCatalog(build + '/rdc.jsonl')
const retained = next.find((x) => x.id === greeting.id)
assert.equal(retained.archived, false)
assert.notEqual(retained.source, greeting.source)
assert.deepEqual(retained.conversation, greeting.conversation)
assert.equal(next.find((x) => x.id === changed.id).archived, true)
assert.ok(
  JSON.parse(readFileSync(build + '/edition.json')).review.some(
    (x) => x.id === changed.id,
  ),
)
const catalog = new Map(next.map((r) => [r.id, r]))
for (const old of baseline) {
  const found = catalog.get(old.id)
  assert.ok(found)
  for (const key of [
    'alternative',
    'conversation',
    'roman',
    'nativeRoman',
    'autoRoman',
    'form',
    'related',
    'suggestions',
    'reviewed',
  ])
    assert.deepEqual(found[key], old[key])
}
const path = globSync(build + '/v3/d1/**/*.sqlite').find(
  (p) => !p.endsWith('metadata.sqlite'),
)
const db = new DatabaseSync(path, { readOnly: true })
try {
  const get = db.prepare(
    'SELECT display FROM term JOIN entry ON entry_id=id WHERE kind=? AND key=?',
  )
  assert.equal(get.get('conversation', 'hello').display, 'নমস্কার')
  assert.ok(!get.all('conversation', 'dad').some((x) => x.display === 'বাবা'))
  if (JSON.parse(readFileSync(dir + '/options.json')).entries?.['p0348-e011'])
    assert.equal(get.get('preferred', 'poor').display, 'গরীব')
} finally {
  db.close()
}
assert.equal(readFileSync('private/current.json', 'utf8'), initial)
assert.equal(readFileSync(catalogPath, 'utf8'), edits)
console.log(
  'Rehearsal passed. Preserved',
  baseline.length,
  'catalog records.',
  next.filter((x) => x.archived).length,
  'held for edition review.',
)
