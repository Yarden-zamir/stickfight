// Recorded fights, cards and rules. A change of the engine that is not a change of the rules must not change them.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { cleanCards, rules, runRound } from '../../src/engine/index.js'

const golden = name => JSON.parse(readFileSync(new URL(`../golden/${name}.json`, import.meta.url), 'utf8'))
const plainJson = value => JSON.parse(JSON.stringify(value))

function canon(value) {
  if (Array.isArray(value)) return `[${value.map(canon).join()}]`
  if (typeof value !== 'object' || value === null) return JSON.stringify(value)
  const pairs = Object.keys(value)
    .sort()
    .map(key => `${JSON.stringify(key)}:${canon(value[key])}`)
  return `{${pairs.join()}}`
}
const hash = value => createHash('sha256').update(canon(value)).digest('hex')

test('every recorded fight goes the same way, beat for beat', () => {
  const fights = golden('fights')
  assert.ok(fights.length > 300)
  fights.forEach(({ a, b, round, explained, plain, full }, i) => {
    const fight = runRound(a, b, round, { explain: true, version: 4 })
    if (full) assert.deepEqual(plainJson(fight), full, `fight ${i}`)
    assert.equal(hash(fight), explained, `fight ${i}, explained`)
    assert.equal(hash(runRound(a, b, round, { version: 4 })), plain, `fight ${i}, plain`)
  })
})

test('cards are accepted, cleaned and refused with the same words', () => {
  for (const { cards, round, ok, error } of golden('cards')) {
    if (ok) assert.deepEqual(cleanCards(cards, round), ok)
    else assert.throws(() => cleanCards(cards, round), { name: 'BadCard', message: error })
  }
})

test('rules() describes the same rules', () => {
  assert.deepEqual(plainJson(rules()), golden('rules'))
})
