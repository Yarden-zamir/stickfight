import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMemory, hasRoom } from '../../src/web/memory.js'

/** A storage with room for so many letters. */
function storageOf(room) {
  const kept = new Map()
  return {
    getItem: key => kept.get(key) ?? null,
    removeItem: key => kept.delete(key),
    setItem(key, text) {
      const used = [...kept].reduce((sum, [other, value]) => sum + (other === key ? 0 : value.length), 0)
      if (used + text.length > room) throw Error('QuotaExceededError')
      kept.set(key, text)
    },
  }
}

test('a full storage never brings back an old value, and says that it is full', () => {
  let losses = 0
  const storage = storageOf(20)
  const memory = createMemory('m:', { storage: () => storage, onLoss: () => losses++ })
  memory.write('game', [1])
  assert.equal(losses, 0)
  memory.write('game', Array(20).fill(2))
  assert.deepEqual(memory.read('game'), Array(20).fill(2))
  assert.equal(losses, 1)
  memory.write('game', [3])
  assert.deepEqual(createMemory('m:', { storage: () => storage }).read('game'), [3], 'with room again it is saved')
  memory.drop('game')
  assert.equal(memory.read('game'), undefined)
})

test('a browser that forbids its storage still remembers until the page closes', () => {
  const storage = () => {
    throw Error('SecurityError')
  }
  const memory = createMemory('m:', { storage })
  memory.write('name', 'Ann')
  assert.equal(memory.read('name'), 'Ann')
  assert.equal(hasRoom(storage), false)
})

test('there is room for a fight, or there is not', () => {
  const [large, small] = [storageOf(1e6), storageOf(100)]
  assert.equal(
    hasRoom(() => large),
    true,
  )
  assert.equal(large.getItem('cheese:room'), null)
  assert.equal(
    hasRoom(() => small),
    false,
  )
})
