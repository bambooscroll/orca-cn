import test from 'node:test'
import assert from 'node:assert/strict'
import { flatten, placeholderCounts, makeProtectedTest, pruneProtected, nest } from '../scripts/lib/catalog.mjs'

test('flatten and nest round-trip nested keys', () => {
  const source = { a: { b: 'hello', c: { d: 'world' } } }
  const flat = flatten(source)
  assert.deepEqual([...flat.keys()], ['a.b', 'a.c.d'])
  assert.deepEqual(flatten(nest(flat)), flat)
})

test('placeholderCounts preserves repeated and distinct placeholders', () => {
  assert.deepEqual(placeholderCounts('{{count}} of {{count}} in <b>{name}</b>'), {
    '{{count}}': 2,
    '<b>': 1,
    '</b>': 1,
    '{name}': 1,
  })
})

test('protected paths include plural forms, prefixes and plugin settings', () => {
  const isProtected = makeProtectedTest(
    { keys: ['settings.delete.confirm'], prefixes: ['bots.access.'] },
    new Set(['auto.components.settings.plugins.search.title'])
  )
  assert.equal(isProtected('settings.delete.confirm'), true)
  assert.equal(isProtected('settings.delete.confirm_one'), true)
  assert.equal(isProtected('settings.delete.confirm.child'), true)
  assert.equal(isProtected('bots.access.anything'), true)
  assert.equal(isProtected('auto.components.settings.PluginConsentDialog.title'), true)
  assert.equal(isProtected('auto.components.settings.plugins.search.title'), false)
  assert.equal(isProtected('settings.appearance.title'), false)
})

test('pruneProtected removes protected copy while keeping exempt chrome', () => {
  const chrome = new Set(['auto.components.settings.PluginDetailSections.mcpServer'])
  const isProtected = makeProtectedTest({ keys: ['settings.delete.confirm'], prefixes: [] }, chrome)
  const tree = {
    settings: {
      delete: { confirm: 'Delete?' },
      appearance: { title: 'Appearance' },
    },
    auto: {
      components: {
        settings: {
          PluginConsentDialog: { title: 'Allow plugin?' },
          PluginDetailSections: { mcpServer: 'MCP server' },
        },
      },
    },
  }
  const pruned = pruneProtected(tree, '', isProtected, chrome)
  assert.deepEqual(flatten(pruned), flatten({ auto: { components: { settings: { PluginDetailSections: { mcpServer: 'MCP server' } } } }, settings: { appearance: { title: 'Appearance' } } }))
})
