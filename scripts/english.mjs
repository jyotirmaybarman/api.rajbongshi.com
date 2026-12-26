import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { meanings } from './preview-index.mjs'
const require = createRequire(import.meta.url)
const tags = require('wink-lexicon/src/lexicon')
const uncountable = require('wink-lexicon/src/uncountable-nouns')
const spellings = new Map()
for (const pair of [
  'colour color',
  'honour honor',
  'neighbour neighbor',
  'centre center',
  'favourite favorite',
  'labour labor',
  'theatre theater',
  'traveller traveler',
  'behaviour behavior',
  'defence defense',
  'grey gray',
]) {
  const [uk, us] = pair.split(' ')
  spellings.set(uk, us)
  spellings.set(us, uk)
}
const parts = {
  'বি.': 'noun',
  'ক্রি.': 'verb',
  'বিণ.': 'adj',
  'ক্রি. বিণ.': 'adv',
}
const labels = {
  noun: ['NNS'],
  verb: ['VBD', 'VBN', 'VBG', 'VBZ'],
  adj: ['JJR', 'JJS'],
}

function add(map, key, value) {
  if (!map.has(key)) map.set(key, new Set())
  map.get(key).add(value)
}
export function generate(rows) {
  const forms = new Map(),
    synonyms = new Map()
  const wanted = new Set()
  for (const r of rows)
    for (const s of r.senses) {
      const pos = parts[s.grammar?.original || r.grammar?.original]
      for (const word of meanings(s.english_original)) {
        const root = pos === 'verb' ? word.replace(/^to /, '') : word
        wanted.add(pos + ':' + root)
        if (pos === 'verb') wanted.add(pos + ':' + root.split(' ')[0])
      }
    }
  for (const pos of Object.values(parts)) {
    const path = new URL(
      '../node_modules/wordnet-db/dict/data.' + pos,
      import.meta.url,
    )
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      if (!/^\d/.test(line)) continue
      const fields = line.split(' | ')[0].split(' ')
      const words = []
      for (let i = 0; i < parseInt(fields[3], 16); i++) {
        const word = fields[4 + i * 2]
          .replaceAll('_', ' ')
          .replace(/\([a-z]+\)$/, '')
        if (/^[a-z][a-z -]{1,53}$/.test(word)) words.push(word)
      }
      for (const word of words)
        if (wanted.has(pos + ':' + word))
          for (const other of words)
            if (word !== other) add(synonyms, pos + ':' + word, other)
    }
  }
  for (const [pos, allowed] of Object.entries(labels)) {
    const exceptions = require(
      'wink-lexicon/src/wn-' +
        (pos === 'adj' ? 'adjective' : pos) +
        '-exceptions',
    )
    for (const [word, list] of Object.entries(tags)) {
      if (!/^[a-z]{3,}$/.test(word) || !allowed.some((t) => list.includes(t)))
        continue
      const bases = Object.hasOwn(exceptions, word) ? [exceptions[word]] : []
      if (!bases.length) {
        if (pos !== 'adj' && word.endsWith('s')) bases.push(word.slice(0, -1))
        if (pos !== 'adj' && /(x|ch|sh|ss|zz|o)es$/.test(word))
          bases.push(word.slice(0, -2))
        if (pos !== 'adj' && word.endsWith('ies'))
          bases.push(word.slice(0, -3) + 'y')
        if (pos === 'verb' && /(ing|ed)$/.test(word)) {
          const stem = word.replace(/(ing|ed)$/, '')
          bases.push(stem, stem + 'e', stem.replace(/i$/, 'y'))
        }
      }
      const matches = [...new Set(bases)].filter(
        (b) =>
          b !== word &&
          tags[b]?.includes?.({ noun: 'NN', verb: 'VB', adj: 'JJ' }[pos]),
      )
      if (matches.length === 1 && wanted.has(pos + ':' + matches[0]))
        add(forms, pos + ':' + matches[0], word)
    }
  }
  return (anchor) => {
    const [, , , english, grammar] = anchor
    const pos = parts[grammar],
      original = meanings(english)
    const form = new Set(),
      suggested = new Set()
    for (const term of original) {
      if (spellings.has(term)) form.add(spellings.get(term))
      const infinitive =
        pos === 'verb' && /^to [a-z]+(?: [a-z]+){0,3}$/.test(term)
      const root = infinitive ? term.slice(3) : term
      const verb = root.split(' ')[0]
      if (infinitive) form.add(root)
      if (pos !== 'noun' || !Object.hasOwn(uncountable, root)) {
        const base = infinitive ? verb : root
        for (const variant of forms.get(pos + ':' + base) || []) {
          const value = variant + root.slice(base.length)
          if (value.length <= 64) form.add(value)
        }
      }
      for (const candidate of synonyms.get(pos + ':' + root) || [])
        suggested.add(candidate)
    }
    for (const word of original) {
      form.delete(word)
      suggested.delete(word)
    }
    return { form: [...form].sort(), suggestions: [...suggested].slice(0, 12) }
  }
}
