import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { adapt } from '../../../src/web/arena/old/adapt.js'

const LIKE_TODAY = 3 // since then only the number of cards has changed, not the fight
const ARCHIVE = new URL('../../../archive/', import.meta.url)
const matches = readdirSync(ARCHIVE)
  .filter(name => name !== 'index.json')
  .map(name => JSON.parse(readFileSync(new URL(name, ARCHIVE))))

test('a match of today goes through the door untouched', () => {
  const today = matches.filter(({ rules }) => rules >= LIKE_TODAY)
  assert.ok(today.length)
  for (const match of today) assert.equal(adapt(match), match)
})

test('an old match gets what the arena reads today, and the original stays as it was', () => {
  const old = matches.filter(({ rules }) => !(rules >= LIKE_TODAY))
  assert.ok(old.length)
  for (const match of old) {
    const before = JSON.stringify(match)
    const adapted = adapt(match)
    assert.equal(JSON.stringify(match), before)
    assert.ok(adapted.old)
    for (const { beats } of adapted.rounds) {
      for (const event of beats.flatMap(({ a, b }) => [a, b])) {
        assert.equal(typeof event.power, 'number')
        assert.equal(typeof event.tired, 'boolean')
        if (event.boo) assert.ok(event.stall > event.patience, 'cheese only flies when the patience is over')
      }
    }
  }
})
