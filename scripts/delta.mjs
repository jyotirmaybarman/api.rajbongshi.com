import assert from 'node:assert/strict'
import { columns, keys, keyOf, schema } from './compact.mjs'
function quote(v) {
  if (v === null) return 'NULL'
  if (typeof v === 'number') {
    assert.ok(Number.isSafeInteger(v))
    return String(v)
  }
  assert.equal(typeof v, 'string')
  assert.ok(!v.includes('\0'))
  return "'" + v.replaceAll("'", "''") + "'"
}
export function plan(next, prior = {}, previous = null) {
  const statements = []
  let writes = 0,
    deletes = 0
  if (previous === null) statements.push(schema.trim())
  else assert.match(previous, /^private-compact-[a-f0-9]{64}$/)
  for (const [table, cols] of Object.entries(columns)) {
    const old = new Map(
      (prior[table] || []).map((row) => [keyOf(table, row), row]),
    )
    const head =
      'INSERT OR REPLACE INTO ' +
      table +
      ' (' +
      [...cols, 'digest'].join(',') +
      ') VALUES '
    let tuples = [],
      size = 0
    function flush() {
      if (tuples.length) statements.push(head + tuples.join(',') + ';')
      tuples = []
      size = 0
    }
    for (const row of next.tables[table]) {
      const key = keyOf(table, row)
      const before = old.get(key)
      old.delete(key)
      if (before?.digest === row.digest) continue
      const tuple =
        '(' + [...cols, 'digest'].map((c) => quote(row[c])).join(',') + ')'
      const bytes = Buffer.byteLength(tuple) + 1
      assert.ok(bytes < 80000, 'Oversized row')
      if (size + bytes > 80000) flush()
      tuples.push(tuple)
      size += bytes
      writes++
    }
    flush()
    for (const row of old.values()) {
      statements.push(
        'DELETE FROM ' +
          table +
          ' WHERE ' +
          keys[table].map((k) => k + '=' + quote(row[k])).join(' AND ') +
          ';',
      )
      deletes++
    }
  }
  if (writes || deletes || previous !== next.release) {
    assert.match(next.release, /^(?:private-compact|public)-[a-f0-9]{64}$/)
    statements.push(
      'INSERT OR REPLACE INTO release_info VALUES(1,' +
        quote(next.release) +
        ",'compact-v1');",
    )
  }
  return { writes, deletes, sql: statements.join('\n') }
}
export function inventory(db) {
  return Object.fromEntries(
    Object.entries(keys).map(([table, k]) => [
      table,
      db.prepare('SELECT ' + k.join(',') + ',digest FROM ' + table).all(),
    ]),
  )
}
