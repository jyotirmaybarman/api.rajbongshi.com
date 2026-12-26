import { nativeTerms } from './roman.mjs'
import { normalizeKey as key } from '../src/normalize.ts'

// Only for exploratory local lookup. These candidates do not assert editorial approval.
export function meanings(text) {
  const clean = key(text || '')
    .replace(/[.!;]+$/u, '')
    .trim()
  if (!clean || /[\n\r]/u.test(text)) return []
  if (!/[,;]/.test(clean)) return [clean]
  // Avoid treating fragments of explanations or parentheticals as synonyms.
  const parts = clean.split(/[,;]/).map((x) => x.trim())
  if (
    parts.some(
      (p) =>
        !p ||
        p.split(' ').length > 4 ||
        /[()[\]:"“”]|[.!?] |^(?:etc|which|who|especially|usually|as |e\.g\.)\b/u.test(
          p,
        ),
    )
  )
    return []
  return parts
}

export function prepare(rows, ids, options = {}, additions = new Map()) {
  const entries = [],
    terms = [],
    held = [],
    byMeaning = new Map(),
    byWord = new Map()
  const indexed = new Set()
  function put(lang, kind, value, id, ordinal = 0) {
    const k = key(value)
    if (
      (!/[\p{L}\p{N}]/u.test(k) && !/^◌[\u0981-\u0983]$/u.test(k)) ||
      [...k].length > 64 ||
      /[\p{Cc}*%_?]/u.test(k)
    )
      return
    const identity = JSON.stringify([lang, kind, k, id, ordinal])
    if (indexed.has(identity)) return
    indexed.add(identity)
    terms.push([lang, kind, k, id, ordinal])
  }
  for (const r of rows) {
    const id = ids[r.id],
      word = r.expanded_form || r.headword.original
    const senses = r.senses.map((s) => {
      const refs = s.cross_references
        .filter((x) => x.relation === 'see' && x.target_text)
        .map((x) => x.target_text)
      const rdc = additions.get(s.id)
      return {
        ...(rdc && Object.keys(rdc).length ? { rdc } : {}),
        grammar: s.grammar?.original || r.grammar?.original || null,
        native: s.definition_original || null,
        english:
          s.english_original ||
          (!s.definition_original && refs.length
            ? 'See ' + refs.join(', ')
            : null),
      }
    })
    const reason =
      r.parent_lexeme_id && !r.expanded_form
        ? 'unexpanded'
        : senses.some((s) => !s.native && !s.english)
          ? 'empty-sense'
          : null
    if (reason) {
      held.push([id, word, reason, JSON.stringify(senses)])
      continue
    }
    const config = options.entries?.[r.workflow.locator] || {}
    if (config.word && config.word !== word) throw Error('Stale local mapping')
    const aliases = [
      ...new Set([...r.variants, ...(config.aliases || [])].filter(Boolean)),
    ]
    const pronunciation = r.pronunciation?.original || null
    entries.push([
      id,
      word,
      r.headword.homograph_number == null
        ? null
        : String(r.headword.homograph_number),
      pronunciation,
      JSON.stringify(aliases),
      JSON.stringify(senses),
      ids[r.parent_lexeme_id] || null,
    ])
    byWord.set(id, word)
    put('kam', 'exact', word, id)
    // Accept a typed final ত for printed খণ্ড ত without changing the printed form.
    if (word.endsWith('ৎ')) put('kam', 'variant', word.slice(0, -1) + 'ত', id)
    if (pronunciation) put('kam', 'pronunciation', pronunciation, id)
    for (const alias of aliases) put('kam', 'variant', alias, id)
    const parts = key(word).split(' ')
    if (parts.length > 1) {
      put('kam', 'joined', parts.join(''), id)
      for (const part of parts) put('kam', 'component', part, id)
    }
    r.senses.forEach((s, i) => {
      // Index the original script independently of generated Roman spellings.
      for (const phrase of nativeTerms(s.definition_original)) {
        put('kam', 'native', phrase, id, i)
        if (/[ -]/.test(phrase))
          for (const word of phrase.split(/[ -]+/))
            put('kam', 'nativeToken', word, id, i)
      }
      for (const [kind, list] of Object.entries(additions.get(s.id) || {})) {
        if (kind === 'autoRoman') continue
        if (kind === 'nativeRoman') {
          for (const { spellings } of list)
            for (const term of spellings) put('en', kind, term, id, i)
        } else for (const term of list) put('en', kind, term, id, i)
      }
      const candidates = config.senses?.[i] ?? [
        ...meanings(s.english_original),
        ...s.english_equivalents
          .filter((e) => e.status === 'approved')
          .map((e) => e.text),
      ]
      for (const value of candidates) {
        const k = key(value)
        put('en', 'equivalent', k, id, i)
        if (parts.length > 1 && k.includes(' ')) {
          for (const part of k.split(' ')) put('en', 'phrase', part, id, i)
        }
        if (config.prefer?.includes(k)) put('en', 'preferred', k, id, i)
        if (!byMeaning.has(k)) byMeaning.set(k, [])
        byMeaning.get(k).push([id, i])
      }
      for (const token of (s.english_original || '').match(
        /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu,
      ) || [])
        put('en', 'token', token, id, i)
      for (const ref of s.cross_references)
        if (ref.target_text) put('kam', 'component', ref.target_text, id, i)
    })
  }
  for (const e of entries) if (!byWord.has(e[6])) e[6] = null
  // Follow one explicit relationship only. Do not transitively merge word senses.
  const bySense = new Map()
  for (const [meaning, hits] of byMeaning) {
    for (const [id, i] of hits) {
      const group = id + ':' + i
      if (!bySense.has(group)) bySense.set(group, [])
      bySense.get(group).push(meaning)
    }
  }
  for (const family of [...bySense.values(), ...(options.related || [])]) {
    const members = [...new Set(family.map(key))]
    for (const member of members)
      for (const other of members) {
        if (member === other) continue
        for (const [id, i] of byMeaning.get(other) || [])
          put('en', 'related', member, id, i)
      }
  }
  // A shared whole meaning also links distinct Kamtapuri headwords.
  for (const hits of byMeaning.values()) {
    if (hits.length > 30) continue
    for (const [from] of hits)
      for (const [id, i] of hits)
        if (from !== id) put('kam', 'related', byWord.get(from), id, i)
  }
  return { entries, terms, held }
}
