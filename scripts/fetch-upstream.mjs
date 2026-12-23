#!/usr/bin/env node
// Download the Orca catalogs pinned in upstream.json into the user cache
// (~/.cache/orca-cn/upstream/<tag>/ by default, or ORCA_CN_CACHE_DIR).
// Node 18+; no dependencies.

import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cacheRoot } from './lib/upstream.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pin = JSON.parse(readFileSync(join(root, 'upstream.json'), 'utf8'))
const cacheDir = join(cacheRoot(), 'upstream', pin.tag)
const base = `https://raw.githubusercontent.com/stablyai/orca/${pin.commit}`

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex')
const fetched = {}

async function download(url) {
  let lastError
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(90_000) })
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      lastError = error
      if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, attempt * 1500))
    }
  }
  throw lastError
}

for (const [name, entry] of Object.entries(pin.files)) {
  const url = `${base}/${entry.path}`
  const buffer = await download(url)
  const actual = sha256(buffer)
  if (actual !== entry.sha256) {
    throw new Error(`${name}: sha256 mismatch\n  expected ${entry.sha256}\n  actual   ${actual}`)
  }
  await mkdir(cacheDir, { recursive: true })
  const out = join(cacheDir, `${name}.json`)
  await writeFile(out, buffer)
  fetched[name] = { path: entry.path, sha256: actual, bytes: buffer.length, file: out }
  console.log(`${name}: ${buffer.length} bytes ${actual.slice(0, 12)}…`)
}

await writeFile(
  join(cacheDir, 'downloaded.json'),
  `${JSON.stringify({ tag: pin.tag, commit: pin.commit, files: fetched }, null, 2)}\n`
)
console.log(`ready: ${cacheDir}`)
