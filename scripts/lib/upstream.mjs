import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

// Keep the upstream cache outside the plugin folder: Orca hashes every file in a
// folder plugin, including dot-directories, so a local install would copy it.
export function cacheRoot() {
  if (process.env.ORCA_CN_CACHE_DIR) return resolve(process.env.ORCA_CN_CACHE_DIR)
  return join(homedir(), '.cache', 'orca-cn')
}

export function pinnedPaths(pin = readJson(join(root, 'upstream.json'))) {
  const cache = join(cacheRoot(), 'upstream', pin.tag)
  return {
    pin,
    cache,
    en: join(cache, 'en.json'),
    zh: join(cache, 'zh.json'),
    protected: join(cache, 'protected.json'),
  }
}

export async function ensureUpstream({ allowDownload = true } = {}) {
  const paths = pinnedPaths()
  for (const [name, entry] of Object.entries(paths.pin.files)) {
    const file = paths[name]
    let buffer
    try {
      buffer = await readFile(file)
    } catch {
      if (!allowDownload) {
        throw new Error(`missing ${file}; run: node scripts/fetch-upstream.mjs`)
      }
      const url = `https://raw.githubusercontent.com/stablyai/orca/${paths.pin.commit}/${entry.path}`
      const response = await fetch(url)
      if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
      buffer = Buffer.from(await response.arrayBuffer())
      await mkdir(paths.cache, { recursive: true })
      await writeFile(file, buffer)
    }
    const actual = createHash('sha256').update(buffer).digest('hex')
    if (actual !== entry.sha256) {
      throw new Error(`${name}: sha256 mismatch (expected ${entry.sha256}, got ${actual})`)
    }
  }
  return paths
}
