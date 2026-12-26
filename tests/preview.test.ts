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

test('native lookup keeps the printed form, full gloss and constituent words distinct', () => {
  const rows = [
    {
      id: 'a',
      headword: { original: 'দণ্ডবৎ' },
      variants: [],
      workflow: { locator: 'a' },
      senses: ['ভক্তি', 'দণ্ডবত, ঘরের ভিতর'].map((definition_original) => ({
        definition_original,
        english_equivalents: [],
        cross_references: [],
      })),
    },
  ]
  const { terms } = prepare(rows, { a: 'word' })
  for (const [kind, key, index] of [
    ['exact', 'দণ্ডবৎ', 0],
    ['variant', 'দণ্ডবত', 0],
    ['native', 'ভক্তি', 0],
    ['native', 'দণ্ডবত', 1],
    ['native', 'ঘরের ভিতর', 1],
    ['nativeToken', 'ভিতর', 1],
  ]) {
    assert.ok(
      terms.some(
        ([lang, k, q, , i]) =>
          lang === 'kam' && k === kind && q === key && i === index,
      ),
    )
  }
})
