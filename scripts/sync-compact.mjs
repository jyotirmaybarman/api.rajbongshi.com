// The D1 target is inactive. Never replace a public or unrecognized schema.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { snapshot, keys, keyOf } from './compact.mjs'
import { plan } from './delta.mjs'

const args = process.argv.slice(2)
assert.ok(
  args.every((x) =>
    ['--remote', '--apply', '--verify', '--verify-public'].includes(x),
  ),
)
const remote = args.includes('--remote'),
  apply = args.includes('--apply')
const json = (p) => JSON.parse(readFileSync(p, 'utf8'))
const published = args.includes('--verify-public')
  ? json('private/release.json')
  : null
if (published) {
  assert.ok(remote && !apply)
  assert.match(published.release, /^public-[a-f0-9]{64}$/)
}
const config = 'private/wrangler.binding-check.json'
const target = json('private/d1-target.json')
const binding = json(config).d1_databases[0]
assert.equal(binding.database_id, target.database_id)
assert.equal(binding.database_name, target.database_name)
assert.equal(binding.binding, 'DB')
assert.equal(json(config).vars.READS_ENABLED, 'false')
const local = ['--local', '--persist-to', 'private/compact-test']
const command = [
  'execute',
  'DB',
  '--config',
  config,
  ...(remote ? ['--remote'] : local),
]
function cli(params) {
  const output = execFileSync(
    process.execPath,
    ['node_modules/wrangler/bin/wrangler.js', 'd1', ...params, '--json'],
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    },
  )
  // Remote file imports mix progress text with JSON. Verify persisted rows below.
  if (params.includes('--file') && remote) return null
  return JSON.parse(output)
}
function query(sql) {
  const [result] = cli([...command, '--command', sql])
  assert.equal(result.success, true)
  return result.results
}
function state() {
  const names = query(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'",
  )
    .map((r) => r.name)
    .sort()
  if (!names.length) return { prior: {}, release: null }
  assert.deepEqual(names, ['entry', 'release_info', 'search_page'])
  const [info] = query('SELECT * FROM release_info WHERE id=1')
  assert.equal(info.format, 'compact-v1')
  if (published) assert.equal(info.release, published.release)
  else assert.match(info.release, /^private-compact-[a-f0-9]{64}$/)
  const prior = {}
  for (const [table, k] of Object.entries(keys)) {
    const [{ n }] = query('SELECT count(*) n FROM ' + table)
    const rows = []
    for (let start = 0; start < n; start += 4000) {
      const page = query(
        'SELECT ' +
          k.join(',') +
          ',digest FROM ' +
          table +
          ' ORDER BY ' +
          k.join(',') +
          ' LIMIT 4000 OFFSET ' +
          start,
      )
      assert.equal(page.length, Math.min(4000, n - start))
      rows.push(...page)
    }
    prior[table] = rows
  }
  return { prior, release: info.release }
}
execFileSync(process.execPath, ['scripts/check-private.mjs'], {
  stdio: 'inherit',
})
const next = snapshot()
next.db.close()
const { prior, release } = state()
if (published) {
  assert.equal(release, published.release)
  for (const table of Object.keys(keys)) {
    const expected = new Map(
      published.inventory[table].map((row) => [keyOf(table, row), row.digest]),
    )
    for (const row of prior[table]) {
      const k = keyOf(table, row)
      assert.equal(row.digest, expected.get(k), k)
      expected.delete(k)
    }
    assert.equal(expected.size, 0)
  }
  console.log(
    'Verified public release',
    release,
    prior.entry.length,
    prior.search_page.length,
  )
  process.exit(0)
}
const delta = plan(next, prior, release)
const estimate = delta.sql
  ? (release ? 4 : 2) * (delta.writes + delta.deletes) + 100
  : 0
console.log({
  remote,
  release,
  next: next.release,
  writes: delta.writes,
  deletes: delta.deletes,
  estimatedWrites: estimate,
})
if (args.includes('--verify'))
  assert.equal(
    delta.sql.length,
    0,
    'Remote or local state differs from snapshot',
  )
if (!apply && !args.includes('--verify')) process.exit(0)
let after = { prior, release }
if (delta.sql) {
  if (remote) {
    const tested = json('private/compact-tested.json')
    assert.equal(tested.release, next.release, 'Run a local import first')
    const databases = cli(['list'])
    assert.equal(
      databases.length,
      1,
      'Check account-wide capacity before importing multiple databases',
    )
    assert.equal(databases[0].uuid, target.database_id)
    const info = cli(['info', target.database_name])
    assert.equal(info.uuid, target.database_id)
    assert.ok(
      Number.isFinite(info.rows_written_24h) &&
        info.rows_written_24h + estimate < 95000,
      'Insufficient D1 budget',
    )
  }
  const file = 'private/' + next.release + '.sql'
  writeFileSync(file, delta.sql)
  const results = cli([...command, '--file', file, '--yes'])
  if (results) {
    assert.ok(results.length && results.every((r) => r.success))
    console.log(
      'D1 write metadata',
      results.reduce((n, r) => n + (r.meta?.rows_written || 0), 0),
    )
  }
  after = state()
}
assert.equal(
  plan(next, after.prior, after.release).sql.length,
  0,
  'Mismatch after import',
)
assert.equal(
  query(
    'SELECT count(*) n FROM entry e WHERE parent IS NOT NULL AND NOT EXISTS(SELECT 1 FROM entry WHERE id=e.parent)',
  )[0].n,
  0,
)
const report = {
  release: after.release,
  entries: after.prior.entry.length,
  pages: after.prior.search_page.length,
  verified: new Date().toISOString(),
}
writeFileSync(
  remote ? 'private/compact-remote.json' : 'private/compact-tested.json',
  JSON.stringify(report),
)
console.log(report)
