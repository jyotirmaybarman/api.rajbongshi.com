import test from 'node:test'
import assert from 'node:assert/strict'
import { meanings, prepare } from '../scripts/preview-index.mjs'
test('preview separates short equivalents, phrases, associations and prose', () => {
  assert.deepEqual(meanings('sad, unhappy.'), ['sad', 'unhappy'])
  assert.deepEqual(meanings('very poor.'), ['very poor'])
  assert.deepEqual(
    meanings('a custom which was once popular, especially among children.'),
    [],
  )
  const rows = ['sad, unhappy', 'unhappy', 'a sad person', null].map(
    (english_original, i) => ({
      id: String(i),
      headword: { original: 'word' + i },
      workflow: { locator: String(i) },
      variants: [],
      senses: [
        { english_original, english_equivalents: [], cross_references: [] },
      ],
    }),
  )
  const { entries, held, terms } = prepare(rows, ['a', 'b', 'c', 'd'])
  assert.equal(entries.length, 3)
  assert.equal(held.length, 1)
  const has = (kind, id) =>
    terms.some((t) => t[1] === kind && t[2] === 'sad' && t[3] === id)
  assert.ok(has('equivalent', 'a') && has('related', 'b') && has('token', 'c'))
  assert.ok(!has('equivalent', 'c') && !has('equivalent', 'b'))
})
