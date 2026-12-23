// Shared catalog helpers for the orca-cn build and audit scripts.

export const PLURAL_SUFFIX = /_(?:zero|one|two|few|many|other)$/
const PLACEHOLDER = /\{\{[^}]+\}\}|\{[A-Za-z][A-Za-z0-9_]*\}|<\/?[a-z][a-z0-9]*>/g

export function flatten(node, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.set(path, value)
    else if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, path, out)
  }
  return out
}

export function nest(entries) {
  const tree = {}
  for (const path of [...entries.keys()].sort()) {
    const parts = path.split('.')
    let node = tree
    for (const part of parts.slice(0, -1)) {
      node = node[part] ??= {}
    }
    node[parts.at(-1)] = entries.get(path)
  }
  return tree
}

export function placeholders(value) {
  return [...value.matchAll(PLACEHOLDER)].map((match) => match[0]).sort()
}

export function placeholderCounts(value) {
  const counts = {}
  for (const token of placeholders(value)) counts[token] = (counts[token] ?? 0) + 1
  return counts
}

export function makeProtectedTest({ keys, prefixes }, chrome) {
  const keySet = new Set(keys)
  const pluralBase = (candidate) => candidate.replace(PLURAL_SUFFIX, '')
  return (path) => {
    if (prefixes.some((prefix) => path.startsWith(prefix))) return true
    let candidate = path
    while (candidate) {
      if (keySet.has(candidate) || keySet.has(pluralBase(candidate))) return true
      const cut = candidate.lastIndexOf('.')
      candidate = cut === -1 ? '' : candidate.slice(0, cut)
    }
    if (!path.startsWith('auto.components.settings.')) return false
    if (chrome.has(path)) return false
    return /^plugin/i.test(path.slice('auto.components.settings.'.length))
  }
}

export function pruneProtected(node, path, isProtected, chrome, onlyChrome = false) {
  const out = {}
  for (const [key, value] of Object.entries(node)) {
    const childPath = path ? `${path}.${key}` : key
    const object = value && typeof value === 'object' && !Array.isArray(value)
    if (onlyChrome) {
      if (![...chrome].some((exempt) => exempt === childPath || exempt.startsWith(`${childPath}.`))) continue
      const kept = object ? pruneProtected(value, childPath, isProtected, chrome, true) : value
      if (object && Object.keys(kept).length === 0) continue
      out[key] = kept
      continue
    }
    if (chrome.has(childPath)) {
      out[key] = value
      continue
    }
    if (isProtected(childPath)) {
      const kept = object ? pruneProtected(value, childPath, isProtected, chrome, true) : null
      if (kept && Object.keys(kept).length > 0) out[key] = kept
      continue
    }
    if (!object) {
      out[key] = value
      continue
    }
    const kept = pruneProtected(value, childPath, isProtected, chrome)
    if (Object.keys(kept).length > 0) out[key] = kept
  }
  return out
}
