#!/usr/bin/env node
// Builds locales/zh.json from the pinned upstream catalogs plus the curated
// overrides and terminology rules in translation/.
//
//   node scripts/build-pack.mjs [--check] [--no-write]

import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flatten, nest, makeProtectedTest, pruneProtected } from './lib/catalog.mjs'
import { ensureUpstream, readJson, root } from './lib/upstream.mjs'

const args = new Set(process.argv.slice(2))
const checkOnly = args.has('--check')
const noWrite = args.has('--no-write') || checkOnly

const upstream = await ensureUpstream()
const en = flatten(readJson(upstream.en))
const zh = flatten(readJson(upstream.zh))
const protectedData = readJson(upstream.protected)

const overrides = readJson(join(root, 'translation/overrides.json'))
const glossary = readJson(join(root, 'translation/glossary.json'))
const chrome = new Set(readJson(join(root, 'translation/translatable-chrome.json')).paths)

const unknownOverrides = Object.keys(overrides).filter((key) => !en.has(key))
const emptyOverrides = Object.entries(overrides).filter(([, value]) => !value.trim())

const entries = new Map()
const missing = []
let fromOverride = 0
let fromUpstream = 0

for (const [key, englishValue] of en) {
  if (Object.hasOwn(overrides, key)) {
    entries.set(key, overrides[key])
    fromOverride += 1
  } else if (typeof zh.get(key) === 'string' && zh.get(key).length > 0) {
    entries.set(key, zh.get(key))
    fromUpstream += 1
  } else {
    missing.push(key)
  }
}

// A language pack should cover the current English catalog, not carry retired keys.
const extra = [...entries.keys()].filter((key) => !en.has(key))

// Chinese has one plural form; mirror a missing sibling so coverage and lookups stay complete.
let mirrored = 0
for (const [key, value] of [...entries]) {
  const match = key.match(/^(.*)_(one|other)$/)
  if (!match) continue
  const sibling = `${match[1]}_${match[2] === 'one' ? 'other' : 'one'}`
  if (en.has(sibling) && !entries.has(sibling)) {
    entries.set(sibling, value)
    mirrored += 1
  }
}

function replaceBotTerm(value) {
  // Leave interpolation placeholders ({{bot}}) alone; translate the English word only.
  return value.replace(/(?<![\w{.-])[Bb]ots?(?![\w}.-])/g, '机器人')
}

function applyRules(entries) {
  let replaced = 0
  for (const rule of glossary.disallowed ?? []) {
    for (const [key, value] of entries) {
      if (value.includes(rule.term)) {
        entries.set(key, value.split(rule.term).join(rule.replacement))
        replaced += 1
      }
    }
  }
  for (const rule of glossary.replacements ?? []) {
    const include = new RegExp(rule.englishInclude, 'i')
    const exclude = rule.englishExclude ? new RegExp(rule.englishExclude, 'i') : null
    for (const [key, value] of entries) {
      if (!value.includes(rule.from)) continue
      const source = en.get(key)
      if (source === undefined) continue
      if (!include.test(source) || exclude?.test(source)) continue
      entries.set(key, value.split(rule.from).join(rule.to))
      replaced += 1
    }
  }
  for (const [key, value] of entries) {
    const source = en.get(key)
    if (source === undefined || !/\bbots?\b/i.test(source)) continue
    if (/(?<![\w{.-])([Bb])ots?(?![\w}.-])/.test(value)) {
      entries.set(key, replaceBotTerm(value))
      replaced += 1
    }
  }
  // Undo spaces that only made sense around a Latin word after swapping it for Chinese.
  for (const [key, value] of entries) {
    const cleaned = value
      .replace(/(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff“”‘’（），。；：！？])/g, '')
      .replace(/(?<=[“”‘’（，。；：！？]) +(?=[\u3400-\u9fff])/g, '')
    if (cleaned !== value) {
      entries.set(key, cleaned)
      replaced += 1
    }
  }
  return replaced
}

const ruleEdits = applyRules(entries)

// Drop protected copy; Orca refuses to let a language pack replace security strings.
const isProtected = makeProtectedTest(protectedData, chrome)
const before = entries.size
const pruned = pruneProtected(nest(entries), '', isProtected, chrome)
const catalog = flatten(pruned)
const protectedRemoved = before - catalog.size
const leakedProtected = [...catalog.keys()].filter((key) => isProtected(key))

const json = `${JSON.stringify(nest(catalog), null, 2)}\n`
const out = join(root, 'locales/zh.json')

let changed = true
try {
  changed = (await readFile(out, 'utf8')) !== json
} catch {
  changed = true
}

if (!noWrite && changed) await writeFile(out, json)

const report = {
  upstream: { tag: upstream.pin.tag, commit: upstream.pin.commit, english: en.size, upstreamChinese: zh.size },
  entries: catalog.size,
  fromOverride,
  fromUpstream,
  mirrored,
  ruleEdits,
  protectedRemoved,
  leakedProtected: leakedProtected.length,
  missing: missing.length,
  extra: extra.length,
  unknownOverrides: unknownOverrides.length,
  emptyOverrides: emptyOverrides.length,
  bytes: Buffer.byteLength(json),
  changed,
  written: !noWrite && changed,
}
console.log(JSON.stringify(report, null, 2))

if (missing.length > 0) {
  console.error(`missing translations (${missing.length}): ${missing.slice(0, 10).join(', ')}`)
}
if (unknownOverrides.length > 0) {
  console.error(`overrides not in English catalog (${unknownOverrides.length}): ${unknownOverrides.slice(0, 10).join(', ')}`)
}
if (leakedProtected.length > 0) {
  console.error(`protected strings leaked (${leakedProtected.length}): ${leakedProtected.slice(0, 10).join(', ')}`)
}
if (checkOnly && changed) {
  console.error('locales/zh.json is out of date; run node scripts/build-pack.mjs')
}
if (missing.length > 0 || unknownOverrides.length > 0 || emptyOverrides.length > 0 || leakedProtected.length > 0 || (checkOnly && changed)) {
  process.exit(1)
}
