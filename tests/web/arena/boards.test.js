import assert from 'node:assert/strict'
import { test } from 'node:test'

// A page on which nothing was dealt yet.
globalThis.matchMedia = () => ({ matches: false })
globalThis.document = { getElementById: () => ({ querySelector: () => null }), querySelectorAll: () => [] }
const { createBoards } = await import('../../../src/web/arena/screen/boards.js')
const { createOldLook } = await import('../../../src/web/arena/old/look.js')

for (const [name, old] of [
  ['of today', undefined],
  ['with the first rules', { cells: false }],
])
  test(`a match ${name} that ends before its first round has no card to clear`, () => {
    const parts = { fighters: {}, show: { boards: null, match: { old } }, cards: {}, texts: {} }
    const { clearCard } = createBoards({ ...parts, old: createOldLook(parts) })
    assert.doesNotThrow(() => clearCard('a'))
  })
