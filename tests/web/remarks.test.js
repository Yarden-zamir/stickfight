import assert from 'node:assert/strict'
import { test } from 'node:test'
import { choose, plain, remarks } from '../../src/web/arena/screen/remarks.js'

const NAMES = { a: 'Gouda Vibes', b: 'House Rat' }
const MOVES =
  'jab kick jump_kick uppercut sweep grab cheese_throw fondue scrap charge nibble fly dash block parry dodge sidestep'.split(
    ' ',
  )
const RESULTS = 'hit whiff stuffed parry parried dodged blocked healed interrupted slipped'.split(' ').concat(null)
const BUBBLE = 46 // letters that fit

let seed = 7
const u = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const any = list => list[Math.floor(u() * list.length)]

const event = () => ({
  move: any(MOVES),
  result: any(RESULTS),
  dmg: any([0, 0, 3, 9, 27, 45]),
  hp: Math.floor(u() * 100),
  st: Math.floor(u() * 10),
  x: Math.floor(u() * 13),
  power: Math.floor(u() * 9),
  air: u() < 0.2,
  stunned: u() < 0.1,
  boo: u() < 0.05 ? 5 : 0,
  limit: u() < 0.05,
  flank: u() < 0.1,
  dive: u() < 0.1,
  splat: u() < 0.1,
})

function wildMatch() {
  return Array.from({ length: 6 }, () => {
    const ko = u() < 0.9
    const beats = Array.from({ length: 6 + Math.floor(u() * 14) }, () => ({ a: event(), b: event() }))
    return { ko, winner: any(['a', 'b', ko ? 'a' : null]), beats }
  })
}

test('no line is said twice in a match, and every line fits its bubble', () => {
  const lines = new Set()
  let talks = 0
  for (let match = 0; match < 60; match++) {
    const said = new Set()
    const seen = new Set()
    const rounds = wildMatch()
    rounds.forEach((round, ri) => {
      for (let i = -1; i < round.beats.length; i++) {
        const mood = { a: { level: Math.floor(u() * 4) }, b: { level: 0 } }
        const passing = any([0, 1, 2, null])
        const topics = remarks({ rounds, ri, i, n: NAMES, move: x => x, mood, scene: ri, passing })
        for (const line of topics.flatMap(topic => topic.lines)) {
          lines.add(plain(line, NAMES))
          assert.doesNotMatch(line, /undefined|null|[{}]|\|$/)
          const halves = line.split('|')
          assert.ok(halves.length < 3, line)
          for (const half of halves) assert.ok(half.length <= BUBBLE, `too long: ${half}`)
        }
        const best = choose(topics, u, said, new Set(), NAMES)
        if (!best) continue
        talks++
        assert.ok(!seen.has(best.id), `said twice: ${best.id}`)
        seen.add(best.id)
        said.add(best.id)
        said.add('#' + best.key)
      }
    })
  }
  assert.ok(lines.size > 600, `only ${lines.size} lines`)
  assert.ok(talks > 1000, `only ${talks} remarks`)
})
