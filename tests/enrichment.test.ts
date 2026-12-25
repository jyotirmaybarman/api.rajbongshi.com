import test from 'node:test'
import assert from 'node:assert/strict'
import { reconcile } from '../scripts/enrichment.mjs'
const row = (id: string, word = 'word', meaning = 'first') => ({
  id,
  headword: { original: word },
  senses: [{ id, english_original: meaning }],
})
const initial = reconcile([row('a'), row('b', 'second')], []).catalog
initial[0].conversation = ['hello', 'HI', 'hi', 'first']
test('carry reviewed edits across regenerated ids, positions and reimports', () => {
  const rows = [row('newB', 'second'), row('newA')]
  const result = reconcile(rows, initial)
  assert.deepEqual(result.active.get('newA'), { conversation: ['hello', 'hi'] })
  assert.equal(result.catalog[1].id, 'a')
  assert.equal(result.review.length, 0)
  assert.deepEqual(reconcile(rows, result.catalog).catalog, result.catalog)
})
test('edits stay recoverable but do not leak to changed, ambiguous or missing senses', () => {
  for (const rows of [
    [row('a', 'word', 'changed')],
    [row('c'), row('d')],
    [row('a', 'renamed')],
    [],
  ]) {
    const result = reconcile(rows, initial)
    assert.ok(
      result.catalog
        .find((x) => x.id === 'a' && x.archived)
        ?.conversation.includes('hello'),
    )
    for (const x of result.active.values()) assert.deepEqual(x, {})
    assert.ok(result.review.length)
  }
})
test('reject duplicate ids and unsafe edit data', () => {
  assert.throws(() => reconcile([row('a'), row('a')], []))
  assert.throws(() =>
    reconcile([row('a')], [{ ...initial[0], alternative: ['*'] }]),
  )
})
