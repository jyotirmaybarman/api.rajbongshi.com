import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { generate } from './english.mjs'
import { merged, catalogPath, readCatalog, reconcile } from './enrichment.mjs'
const path = process.argv[2] || merged + '/expanded.jsonl'
const rows = readFileSync(path, 'utf8').trim().split(/\r?\n/).map(JSON.parse)
const prior = existsSync(catalogPath) ? readCatalog() : []
const { catalog, review } = reconcile(rows, prior, generate(rows))
const output = prior.length ? catalogPath + '.next' : catalogPath
if (existsSync(output))
  throw Error(
    'Review the existing ' + output + ' before generating another catalog',
  )
writeFileSync(
  output + '.tmp',
  catalog.map((x) => JSON.stringify(x)).join('\n') + '\n',
  { flag: 'wx' },
)
renameSync(output + '.tmp', output)
console.log({
  output,
  entries: rows.length,
  senses: catalog.length,
  forms: catalog.filter((r) => r.form?.length).length,
  suggestions: catalog.filter((r) => r.suggestions?.length).length,
  review: review.length,
})
