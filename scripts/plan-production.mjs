import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const local = read('wrangler.jsonc')
const snapshot = read('private/current.json')
const budget = Number(process.env.D1_DAILY_WRITES || 100000)
assert.ok(Number.isSafeInteger(budget) && budget > 0)
const baseRows = snapshot.searchable + snapshot.terms + 1
console.log({
  estimateOnly: true,
  baseRows,
  minimumDailyAllowances: Math.ceil(baseRows / budget),
  excluding: 'index updates, migrations, other databases and retries',
})
const targetFile = 'private/d1-target.json'
const target = existsSync(targetFile) ? read(targetFile) : {}
const dbId = process.env.RDC_D1_ID || target.database_id
const dbName = process.env.RDC_D1_NAME || target.database_name || 'rajbongshi-com-dictionary-production'
const release = process.env.RDC_RELEASE
if (!dbId && !release) {
  console.log('No target supplied. No production configuration written.')
} else {
  assert.match(dbId || '', /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i)
  assert.notEqual(dbId, local.d1_databases[0].database_id)
  assert.match(dbName, /^[a-zA-Z0-9_-]+$/)
  if (release) assert.match(release, /^public-[a-f0-9]{64}$/)
  mkdirSync('private', { recursive: true })
  const config = {
    name: 'rajbongshi-dictionary',
    main: '../src/index.ts',
    compatibility_date: local.compatibility_date,
    workers_dev: false,
    preview_urls: false,
    routes: release ? [{pattern:'api.rajbongshi.com',custom_domain:true}] : [],
    vars: {
      ENVIRONMENT: 'production',
      EXPECTED_RELEASE: release || '',
      ALLOWED_ORIGINS: 'https://rajbongshi.com,https://www.rajbongshi.com',
      TURNSTILE_HOSTNAMES: 'rajbongshi.com,www.rajbongshi.com',
      READS_ENABLED: 'false',
      SUGGEST_ENABLED: 'false',
    },
    d1_databases: [{binding:'DB',database_name:dbName,database_id:dbId}],
    ratelimits: local.ratelimits,
  }
  const output = release ? 'private/wrangler.production.json' : 'private/wrangler.binding-check.json'
  writeFileSync(output, JSON.stringify(config,null,2)+'\n')
  console.log(output, dbName, 'Reads and suggestions remain disabled.')
}
