// Search-oriented Latin spellings, not phonetic transcriptions.
const consonants = {
  ক: 'k',
  খ: 'kh',
  গ: 'g',
  ঘ: 'gh',
  ঙ: 'ng',
  চ: 'ch',
  ছ: 'chh',
  জ: 'j',
  ঝ: 'jh',
  ঞ: 'n',
  ট: 't',
  ঠ: 'th',
  ড: 'd',
  ঢ: 'dh',
  ণ: 'n',
  ত: 't',
  থ: 'th',
  দ: 'd',
  ধ: 'dh',
  ন: 'n',
  প: 'p',
  ফ: 'ph',
  ব: 'b',
  ভ: 'bh',
  ম: 'm',
  য: 'j',
  র: 'r',
  ল: 'l',
  শ: 'sh',
  ষ: 'sh',
  স: 's',
  হ: 'h',
  ৰ: 'r',
  ৱ: 'w',
}
const signs = {
  'া': 'a',
  'ি': 'i',
  'ী': 'i',
  'ু': 'u',
  'ূ': 'u',
  'ৃ': 'ri',
  'ে': 'e',
  'ৈ': 'oi',
  'ো': 'o',
  'ৌ': 'ou',
}
const other = {
  ৠ: 'ri',
  ঌ: 'li',
  ৡ: 'li',
  অ: 'o',
  আ: 'a',
  ই: 'i',
  ঈ: 'i',
  উ: 'u',
  ঊ: 'u',
  ঋ: 'ri',
  এ: 'e',
  ঐ: 'oi',
  ও: 'o',
  ঔ: 'ou',
  ৎ: 't',
  'ং': 'ng',
  'ঃ': 'h',
  'ঁ': 'n',
}
const common = new Map(
  Object.entries({
    ভক্তি: ['bhokti', 'bhakti'],
    দণ্ডবত: ['dondobot', 'dandabat'],
    দণ্ডবৎ: ['dondobot', 'dandabat'],
    নমস্কার: ['namaskar', 'nomoskar'],
    গরীব: ['gorib', 'garib'],
    গরিব: ['gorib', 'garib'],
    দুখী: ['dukhi'],
    দুখিত: ['dukhito'],
    দুখিয়া: ['dukhiya'],
    সুখী: ['sukhi'],
    খাওয়া: ['khawa'],
    জল: ['jol'],
    বাবা: ['baba'],
    ছাওয়াল: ['chhawal'],
    ঘর: ['ghor'],
    পানি: ['pani'],
  }).map(([word, values]) => [word.normalize(), values]),
)
const clean = (word) =>
  word
    .normalize()
    .replace(/[\u200c\u200d]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
function latin(raw) {
  const word = clean(raw)
  if (common.has(word)) return common.get(word)[0]
  let out = ''
  for (let i = 0; i < word.length; i++) {
    const letter = word[i]
    if (other[letter]) {
      out += other[letter]
      continue
    }
    let value = consonants[letter]
    if (!value) return ''
    if (word[i + 1] === '়') {
      value = { ড: 'r', ঢ: 'rh', য: 'y' }[letter] || value
      i++
    }
    if (letter === 'য' && word[i - 1] === '্') value = 'y'
    out += value
    if (signs[word[i + 1]]) out += signs[word[++i]]
    else if (word[i + 1] === '্') i++
    else if (i + 1 < word.length || word.length === 1) out += 'o'
  }
  return out
}
export function spellings(text) {
  const word = clean(text)
  if (common.has(word)) return common.get(word)
  const parts = word.split(/[ -]+/).map(latin)
  return parts.every(Boolean) ? [parts.join(' ')] : []
}
export function nativeTerms(text) {
  const terms =
    (text || '').match(
      /[\u0981-\u09e3\u09f0\u09f1\u200c\u200d]+(?:[ -]+[\u0981-\u09e3\u09f0\u09f1\u200c\u200d]+)*/gu,
    ) || []
  return [...new Set(terms)]
}
export function readings(text) {
  return nativeTerms(text)
    .map((word) => ({ word, spellings: spellings(word) }))
    .filter((x) => x.spellings.length)
}
export function withRoman(record) {
  const [word, , native] = record.anchor
  const copy = { ...record }
  if (!copy.roman) {
    // Punctuation and initial hyphens mark printed variants or affixes.
    // Never reconstruct a missing part of an unclear headword.
    const variants = word.includes('⟦')
      ? []
      : word.split(/[,/]/).map((x) =>
          x
            .replace(/^\s*-\s*/, '')
            .replace(/\s*(?:\[continuation\]|[০-৯]+|-)\s*$/, '')
            .replace(/[.•:;]/g, ' ')
            .trim(),
        )
    const values = [
      ...new Set(variants.flatMap(spellings).filter((x) => x.length <= 64)),
    ]
    if (values.length) {
      copy.roman = values
      copy.autoRoman = true
    }
  }
  if (!copy.nativeRoman && native) {
    const items = readings(native)
    if (items.length) copy.nativeRoman = items
    else if (/[অ-হ]/.test(native))
      copy.nativeRoman = [{ word: native, spellings: [] }]
  }
  return copy
}
