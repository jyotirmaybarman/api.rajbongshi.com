import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const key = (s) =>
  (s ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase()
const gloss = (s) =>
  key(s)
    .replace(/[.!?]+$/u, '')
    .trim()
function add(index, k, id) {
  if (!k) return
  if (!index.has(k)) index.set(k, new Set())
  index.get(k).add(id)
}

// The extraction is private review material. Never synthesize an equivalent from prose.
export function extracted(row) {
  if (!row.id || !row.headword?.original || !Array.isArray(row.senses))
    throw Error('Invalid extraction row')
  return {
    id: row.id,
    locator: row.workflow?.locator,
    word: row.expanded_form || row.headword.original,
    aliases: row.variants,
    parent: row.parent_lexeme_id,
    unexpanded: !!row.parent_lexeme_id && !row.expanded_form,
    senses: row.senses.map((s) => ({
      native: s.definition_original,
      english: s.english_original,
      equivalents: s.english_equivalents
        .filter((e) => e.status === 'approved')
        .map((e) => e.text),
    })),
  }
}

export function audit(rows) {
  const problems = [],
    ids = new Map(),
    forms = new Map(),
    standalone = new Set(),
    translations = new Map(),
    glosses = new Map(),
    definitions = new Map()
  const flag = (kind, row, value, blocking = false) =>
    problems.push({ kind, id: row.id, locator: row.locator, value, blocking })
  for (const row of rows) {
    if (!row.id || ids.has(row.id))
      flag('duplicate-or-missing-id', row, row.id, true)
    ids.set(row.id, row)
    if (row.unexpanded || !key(row.word))
      flag('unresolved-form', row, row.word, true)
    if (!row.senses.length) flag('missing-senses', row, row.word, true)
    for (const form of [row.word, ...row.aliases]) {
      add(forms, key(form), row.id)
      if (!row.parent && !key(row.word).includes(' ')) standalone.add(key(form))
    }
    const seen = new Set()
    for (const s of row.senses) {
      const meaning = [key(row.word), key(s.native), gloss(s.english)].join('|')
      if (!key(s.native) && !gloss(s.english))
        flag('empty-sense', row, row.word, true)
      if (seen.has(meaning)) flag('duplicate-sense', row, meaning)
      seen.add(meaning)
      add(definitions, meaning, row.id)
      add(glosses, gloss(s.english), row.id)
      if (gloss(s.english) && !s.equivalents.length)
        flag('needs-english-review', row, s.english)
      for (const term of s.equivalents) add(translations, key(term), row.id)
    }
  }
  for (const row of rows) {
    const chain = new Set([row.id])
    let parent = row.parent
    while (parent) {
      if (chain.has(parent)) {
        flag('parent-cycle', row, parent, true)
        break
      }
      if (!ids.has(parent)) {
        flag('unknown-parent', row, parent, true)
        break
      }
      chain.add(parent)
      parent = ids.get(parent).parent
    }
    const parts = key(row.word).split(' ')
    if (parts.length > 1) {
      for (const part of new Set(parts))
        if (!standalone.has(part)) flag('missing-standalone', row, part)
      if (
        row.parent &&
        ids.has(row.parent) &&
        !key(row.word).includes(key(ids.get(row.parent).word))
      )
        flag('check-parent', row, row.word)
    }
  }
  for (const [kind, index] of [
    ['shared-form', forms],
    ['shared-english-gloss', glosses],
    ['ambiguous-equivalent', translations],
    ['duplicate-definition', definitions],
  ]) {
    for (const [value, set] of index)
      if (set.size > 1)
        problems.push({ kind, value, ids: [...set], blocking: false })
  }
  const counts = {}
  for (const p of problems) counts[p.kind] = (counts[p.kind] || 0) + 1
  return {
    entries: rows.length,
    blocked: problems.filter((p) => p.blocking).length,
    counts,
    problems,
  }
}

export function seedRows(sql) {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(readFileSync('migrations/0001_dictionary.sql', 'utf8'))
    db.exec(sql)
    const rows = db.prepare('SELECT * FROM entry').all()
    if (!rows.length) throw Error('Empty seed')
    return rows.map((r) => {
      const terms = db.prepare('SELECT * FROM term WHERE entry_id=?').all(r.id)
      const senses = JSON.parse(r.senses)
      const aliases = JSON.parse(r.variants)
      if (
        !terms.some(
          (t) =>
            t.kind === 'exact' &&
            t.language === 'kam' &&
            t.key === key(r.display),
        )
      )
        throw Error('Missing headword index')
      const indexed = (language, kind, value, ordinal = 0) =>
        terms.some(
          (t) =>
            t.language === language &&
            t.kind === kind &&
            t.key === value &&
            t.ordinal === ordinal,
        )
      for (const alias of aliases)
        if (!indexed('kam', 'variant', key(alias)))
          throw Error('Missing spelling index')
      const parts = key(r.display).split(' ')
      if (parts.length > 1) {
        if (!indexed('kam', 'joined', parts.join('')))
          throw Error('Missing joined form')
        // The leading word is already covered by the prefix search.
        for (const part of parts.slice(1))
          if (!indexed('kam', 'component', part))
            throw Error('Missing component index')
      }
      for (const t of terms) {
        if (t.kind === 'equivalent') {
          for (const part of t.key.split(' ').slice(1)) {
            if (!indexed('en', 'token', part, t.ordinal))
              throw Error('Missing related English word')
          }
        }
        if (!senses[t.ordinal] || key(t.key) !== t.key || !t.key)
          throw Error('Invalid index key or sense')
        if (t.kind === 'variant' && !aliases.includes(t.key))
          throw Error('Component must not be indexed as a spelling variant')
        if (
          t.kind === 'component' &&
          !key(r.display).split(' ').includes(t.key)
        )
          throw Error('Invalid component')
      }
      return {
        id: r.id,
        word: r.display,
        parent: r.parent,
        aliases,
        senses: senses.map((s, i) => ({
          english: s.english,
          native: s.native,
          equivalents: terms
            .filter(
              (t) =>
                t.language === 'en' &&
                t.kind === 'equivalent' &&
                t.ordinal === i,
            )
            .map((t) => t.key),
        })),
      }
    })
  } finally {
    db.close()
  }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = process.argv[2]
  if (!input) throw Error('Supply expanded.jsonl or --seed')
  const demo = input === '--seed'
  const data = readFileSync(demo ? 'tests/seed.sql' : input)
  const source = new TextDecoder('utf-8', { fatal: true }).decode(data)
  const rows = demo
    ? seedRows(source)
    : source
        .trim()
        .split(/\r?\n/)
        .map((line) => extracted(JSON.parse(line)))
  if (!rows.length) throw Error('No entries')
  const { problems, ...summary } = audit(rows)
  const sha256 = createHash('sha256').update(data).digest('hex')
  console.log({ sha256, ...summary })
  if (!demo) {
    mkdirSync('private', { recursive: true })
    writeFileSync(
      'private/consistency.json',
      JSON.stringify(
        { reviewOnly: true, sha256, ...summary, problems },
        null,
        2,
      ),
    )
  }
  if (summary.blocked || (demo && problems.length)) process.exitCode = 1
}
