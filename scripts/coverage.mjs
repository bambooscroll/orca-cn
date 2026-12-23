#!/usr/bin/env node
// Reports how much of the pinned English catalog the built pack translates.
//
//   node scripts/coverage.mjs [--min 99] [--json]

import { join } from 'node:path'
import { flatten, makeProtectedTest, pruneProtected, nest } from './lib/catalog.mjs'
import { ensureUpstream, readJson, root } from './lib/upstream.mjs'

const argv = process.argv.slice(2)
let min = 99
let asJson = false
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--min') min = Number(argv[i + 1])
  if (argv[i] === '--json') asJson = true
}

const upstream = await ensureUpstream()
const en = flatten(readJson(upstream.en))
const protectedData = readJson(upstream.protected)
const chrome = new Set(readJson(join(root, 'translation/translatable-chrome.json')).paths)
const isProtected = makeProtectedTest(protectedData, chrome)

const translatable = flatten(pruneProtected(nest(en), '', isProtected, chrome))
const pack = flatten(readJson(join(root, 'locales/zh.json')))

const covered = []
const untranslated = []
for (const path of translatable.keys()) {
  const value = pack.get(path)
  if (typeof value === 'string' && value.length > 0) covered.push(path)
  else untranslated.push(path)
}

const percent = translatable.size === 0 ? 0 : (covered.length / translatable.size) * 100
const result = {
  upstreamTag: upstream.pin.tag,
  englishTotal: en.size,
  translatableTotal: translatable.size,
  packEntries: pack.size,
  covered: covered.length,
  untranslated: untranslated.length,
  percent: Number(percent.toFixed(2)),
  min,
}

if (asJson) {
  console.log(JSON.stringify(result, null, 2))
} else {
  console.log(`Orca ${result.upstreamTag}`)
  console.log(`English entries:     ${result.englishTotal}`)
  console.log(`Translatable:        ${result.translatableTotal}`)
  console.log(`Pack entries:        ${result.packEntries}`)
  console.log(`Covered:             ${result.covered} (${result.percent}%)`)
  console.log(`Untranslated:        ${result.untranslated}`)
  if (untranslated.length > 0) {
    console.log('\nMissing paths:')
    for (const path of untranslated.slice(0, 30)) console.log(`  ${path}`)
  }
}

if (percent < min) {
  console.error(`coverage ${result.percent}% is below required ${min}%`)
  process.exit(1)
}
