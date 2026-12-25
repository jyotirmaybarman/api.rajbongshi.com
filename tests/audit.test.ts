import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { audit, seedRows } from '../scripts/audit.mjs'
const sql = readFileSync('tests/seed.sql', 'utf8')
test('seed indexes are consistent and repeatable', () => {
  assert.deepEqual(audit(seedRows(sql + sql)).counts, {})
  assert.throws(() =>
    seedRows(sql + "UPDATE term SET ordinal=99 WHERE kind='token'"),
  )
  assert.throws(() =>
    seedRows(sql + "UPDATE term SET kind='variant' WHERE kind='component'"),
  )
})
test('missing words, shared meanings and cycles require review', () => {
  const word = {
    id: '1',
    word: 'red bird',
    aliases: [],
    parent: '2',
    senses: [{ english: 'bird', equivalents: ['bird'] }],
  }
  const report = audit([word, { ...word, id: '2', parent: '1' }])
  for (const key of [
    'ambiguous-equivalent',
    'duplicate-definition',
    'missing-standalone',
    'parent-cycle',
    'shared-form',
  ])
    assert.ok(report.counts[key])
  assert.equal(report.blocked, 2)
})
test('reject missing related indexes before an import', () => {
  for (const kind of ['variant', 'joined', 'component', 'token']) {
    assert.throws(
      () => seedRows(sql + "DELETE FROM term WHERE kind='" + kind + "'"),
      /Missing/,
    )
  }
})
