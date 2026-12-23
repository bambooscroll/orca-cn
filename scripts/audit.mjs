#!/usr/bin/env node
// Offline sanity checks for the built language pack. `orca plugin validate .`
// remains the authority for plugin/schema rules; this catches translation mistakes.
//
//   node scripts/audit.mjs [--strict]

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { flatten, makeProtectedTest, placeholderCounts, nest, pruneProtected } from './lib/catalog.mjs'
import { ensureUpstream, readJson, root } from './lib/upstream.mjs'

const argv = process.argv.slice(2)
const strict = argv.includes('--strict')

const upstream = await ensureUpstream()
const en = flatten(readJson(upstream.en))
const pack = flatten(readJson(join(root, 'locales/zh.json')))
const protectedData = readJson(upstream.protected)
const chrome = new Set(readJson(join(root, 'translation/translatable-chrome.json')).paths)
const glossary = readJson(join(root, 'translation/glossary.json'))
const isProtected = makeProtectedTest(protectedData, chrome)

const problems = []
const warnings = []

const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029\ufeff\p{Bidi_Control}]/u

for (const [path, value] of pack) {
  if (value.length > 8192) problems.push(`${path}: longer than 8192 characters`)
  if (CONTROL.test(value)) problems.push(`${path}: forbidden control or bidi character`)
  if (isProtected(path)) problems.push(`${path}: protected copy must not be replaced`)
  if (!en.has(path)) {
    warnings.push(`${path}: not in pinned English catalog`)
    continue
  }
  const source = en.get(path)
  const expected = placeholderCounts(source)
  const actual = placeholderCounts(value)
  for (const [token, times] of Object.entries(expected)) {
    if ((actual[token] ?? 0) < times) problems.push(`${path}: missing placeholder ${token}`)
  }
  for (const [token, times] of Object.entries(actual)) {
    if ((expected[token] ?? 0) < times) problems.push(`${path}: placeholder ${token} not in English text`)
  }
  if (value.includes('\n') && !source.includes('\n')) problems.push(`${path}: added a line break`)
  const limit = Math.min(8192, Math.max(64, source.length * 4))
  if (value.length > limit) problems.push(`${path}: longer than ${limit} characters`)
}

const translatable = flatten(pruneProtected(nest(en), '', isProtected, chrome))
for (const path of translatable.keys()) {
  if (!pack.has(path)) warnings.push(`${path}: missing from pack`)
}

// Disallowed terms: a small curated list, not a language-wide correctness proof.
for (const rule of glossary.disallowed ?? []) {
  for (const [path, value] of pack) {
    if (value.includes(rule.term)) problems.push(`${path}: uses disallowed term “${rule.term}” (${rule.meaning})`)
  }
}

// Likely untranslated prose: same as English, contains English function words, has no CJK.
const PROSE = /\b(the|and|with|your|from|this|click|open|save|delete|cancel|loading|failed|try|again|set|needs|about)\b/i
const CJK = /[\u3400-\u9fff]/
for (const [path, value] of pack) {
  if (!en.has(path)) continue
  const source = en.get(path)
  if (value === source && PROSE.test(source) && !CJK.test(value)) {
    warnings.push(`${path}: looks untranslated (${JSON.stringify(source).slice(0, 100)})`)
  }
}

// Quote/space hygiene warnings.
for (const [path, value] of pack) {
  if (/\s+[，。；：！？]/.test(value)) warnings.push(`${path}: space before Chinese punctuation`)
  if (/[\u4e00-\u9fff][A-Za-z]|[A-Za-z][\u4e00-\u9fff]/.test(value)) {
    // Not always wrong (e.g. URLs/brand names), so warning only.
    warnings.push(`${path}: consider CJK/Latin spacing`)
  }
}

const summary = {
  tag: upstream.pin.tag,
  entries: pack.size,
  english: en.size,
  translatable: translatable.size,
  problems: problems.length,
  warnings: warnings.length,
}

console.log(JSON.stringify(summary, null, 2))
if (problems.length > 0) {
  console.log(`\n${problems.length} problem(s):`)
  for (const problem of problems.slice(0, 80)) console.log(`  ${problem}`)
  if (problems.length > 80) console.log(`  …and ${problems.length - 80} more`)
}
if (warnings.length > 0) {
  console.log(`\n${warnings.length} warning(s) (first 40):`)
  for (const warning of warnings.slice(0, 40)) console.log(`  ${warning}`)
  if (warnings.length > 40) console.log(`  …and ${warnings.length - 40} more`)
}
if (problems.length > 0 || (strict && warnings.length > 0)) process.exit(1)
