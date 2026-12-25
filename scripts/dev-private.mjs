import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
const { build } = JSON.parse(readFileSync('private/current.json', 'utf8'))
if (!/^[a-f0-9-]{36}$/.test(build)) throw Error('Invalid local build')
const child = spawn(
  process.execPath,
  [
    'node_modules/wrangler/bin/wrangler.js',
    'dev',
    '--local',
    '--ip',
    '::1',
    '--port',
    '8787',
    '--persist-to',
    resolve('private', build),
  ],
  { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
)
child.on('exit', (code) => (process.exitCode = code ?? 1))
