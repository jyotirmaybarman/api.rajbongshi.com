import assert from 'node:assert/strict'
import test from 'node:test'
import { readings, withRoman } from '../scripts/roman.mjs'
import { reconcile } from '../scripts/enrichment.mjs'

test('Roman spellings are generated for unlisted words and separated by sense', () => {
  assert.deepEqual(readings('বই, গাছ, পাহাড়'), [
    { word: 'বই', spellings: ['boi'] },
    { word: 'গাছ', spellings: ['gachh'] },
    { word: 'পাহাড়', spellings: ['pahar'] },
  ])
  assert.deepEqual(withRoman({ anchor: ['কলম / জল'] }).roman, ['kolom', 'jol'])
  assert.equal(withRoman({ anchor: ['⟦unclear⟧ক'] }).roman, undefined)
})
test('custom readings and intentional deletions survive new source IDs', () => {
  const row = (id: string) => ({
    id,
    headword: { original: 'কলম' },
    senses: [{ id, definition_original: 'গাছ, বই' }],
  })
  const first = reconcile([row('old')], []).catalog
  first[0].nativeRoman[0].spellings = ['gach']
  first[0].nativeRoman[1].spellings = []
  first[0].roman = []
  const next = reconcile([row('new')], first)
  assert.deepEqual(next.catalog[0].nativeRoman, first[0].nativeRoman)
  assert.deepEqual(next.active.get('new'), {
    nativeRoman: [{ word: 'গাছ', spellings: ['gach'] }],
  })
})
