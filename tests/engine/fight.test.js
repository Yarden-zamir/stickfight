import assert from 'node:assert/strict'
import { test } from 'node:test'
import { land } from '../../src/engine/attacks.js'
import { ARENA, BOO, COUNTER, FRESH, HALF, HEAT, POWER_HIT, TIRED, heat, patience } from '../../src/engine/constants.js'
import { BEATS, HP, MOVES, OVERTIME, ROUNDS, cleanBoard, runRound } from '../../src/engine/index.js'
import { beatOf, both, fight, gate, move, randomBoard, randomFights, script, seeded } from './helpers.js'

/** Both moves meet on beat 3, two tiles apart. */
const clash = (mine, theirs) => beatOf(3, script('dash', 'charge', mine), script('charge', 'nibble', theirs))
const wearOf = event => event.calc.by.wear ?? 1

test('grab beats block, block stops a kick, dodge avoids a kick, sweep goes under parry', () => {
  assert.equal(clash('grab', 'block').a.result, 'hit')
  assert.equal(clash('kick', 'block').a.result, 'blocked')
  assert.equal(clash('kick', 'block').a.dmg, 0)
  assert.equal(clash('kick', 'dodge').a.result, 'dodged')
  assert.equal(clash('sweep', 'parry').a.result, 'hit')
})

test('a parry strikes back once, whatever it catches, and does not stun', () => {
  for (const attack of ['jab', 'cheese_throw']) {
    const { a, b } = clash(attack, 'parry')
    assert.deepEqual([a.result, a.dmg, a.stunned, b.result, b.calc.base], ['parried', 0, false, 'parry', COUNTER])
  }
})

test('an attack lands if it hits a height the target is at and does not guard: every pair of moves', () => {
  for (const [attack, rule] of Object.entries(MOVES)) {
    if (!rule.hits) continue
    for (const [answer, defence] of Object.entries(MOVES)) {
      for (const air of [false, true]) {
        const body = air || answer === 'fly' ? ['high'] : ['low', 'mid']
        const reached = rule.hits.filter(height => body.includes(height))
        const guards = attack === 'grab' ? [] : (defence.guards ?? [])
        const open = reached.some(height => !guards.includes(height))
        const evaded = answer === 'dodge' && !['jab', 'sweep'].includes(attack)
        const stopped = answer === 'parry' ? 'parried' : 'blocked'
        const expected = !reached.length ? 'whiff' : evaded ? 'dodged' : open ? 'hit' : stopped
        const result = land({ x: 4, z: 0, air: false }, { x: 5, z: 0, air }, attack, answer)
        assert.equal(result, expected, `${attack} against ${answer}${air ? ' in the air' : ''}`)
      }
    }
  }
})

test('a hit from another lane goes around a guard', () => {
  const at = z => ({ x: 4 + z, z, air: false })
  assert.equal(land(at(0), at(1), 'kick', 'block'), 'hit')
  assert.equal(land(at(0), at(1), 'jab', 'block'), 'whiff')
})

test('a jab catches a dodge that is still in reach', () => {
  const { a, b } = beatOf(2, script('dash', 'jab'), script('charge', 'dodge'))
  assert.deepEqual([a.result, b.x - a.x], ['hit', 2])
})

test('of two hits the slower one does half damage and knocks nobody down', () => {
  const { a, b } = clash('jab', 'sweep')
  assert.deepEqual([a.result, b.result, b.calc.by.late], ['hit', 'hit', HALF])
  assert.ok(!('late' in a.calc.by))
  assert.equal(a.stunned, false)
})

test('the slower hit never arrives after a knockout', () => {
  const last = randomFights(seeded(3), 600, { boardRounds: 1, round: 6 }).map(({ beats }) => beats.at(-1))
  const stuffed = last
    .flatMap(({ a, b }) => [
      [a, b],
      [b, a],
    ])
    .filter(([me]) => me.result === 'stuffed')
  assert.ok(stuffed.length > 0)
  for (const [me, rival] of stuffed) {
    assert.deepEqual([me.dmg, me.hp, 'calc' in me], [0, 0, false])
    assert.ok(rival.hp > 0)
  }
})

test('a stun costs the next beat, and the two beats after it are safe from another', () => {
  const { beats } = fight(script('dash', 'sweep', 'sweep', 'sweep', 'sweep'), script('charge'))
  const stuns = beats.flatMap(({ beat, b }) => (b.move === 'stunned' ? [beat] : []))
  assert.ok(stuns.length > 1)
  stuns.slice(1).forEach((beat, i) => assert.ok(beat - stuns[i] > 3))
})

test('sides do not matter, fighters never cross, and HP stays between 0 and 100', () => {
  const random = seeded(1)
  for (let i = 0; i < 1000; i++) {
    const [mine, theirs] = [randomBoard(random, 6), randomBoard(random, 6)]
    const one = runRound(mine, theirs, 6)
    const other = runRound(theirs, mine, 6)
    assert.deepEqual(one.hp, other.hp.toReversed())
    for (const { a, b } of one.beats) {
      assert.ok(0 <= a.x && a.x < b.x && b.x <= ARENA)
      assert.ok([a, b].every(({ hp, power }) => hp >= 0 && hp <= HP && power >= 0 && power <= 9))
    }
  }
})

test('a loop with enough different moves stays at full strength, a shorter one wears out', () => {
  const moves = ['jab', 'kick', 'uppercut', 'cheese_throw', 'jump_kick', 'sweep']
  const worn = count =>
    fight(script(...moves.slice(0, count))).beats.filter(({ a }) => (a.calc?.by.wear ?? 1) < 1).length
  assert.equal(worn(FRESH + 1), 0)
  assert.ok(worn(FRESH) > 0)
})

test('a repeated move does half damage, then a quarter, and never less. Nothing else limits it', () => {
  const { beats } = fight(script('cheese_throw'), script('charge'))
  const first = beats.slice(0, 4).map(({ a }) => a)
  assert.deepEqual(first.map(wearOf), [1, HALF, TIRED, TIRED])
  assert.ok(first.every(({ move }) => move === 'cheese_throw'))
})

test('a counter tires like any attack', () => {
  const { beats } = fight(script('parry', 'sidestep'), script('jab', 'jab'))
  const counters = beats.map(({ a }) => a).filter(({ result }) => result === 'parry')
  assert.deepEqual(counters.slice(0, 3).map(wearOf), [1, HALF, TIRED])
})

test('nobody guards twice in a row', () => {
  const { beats } = fight(script('parry', 'parry', 'block', 'dodge'), script('parry', 'block'))
  for (const side of ['a', 'b']) {
    const guards = beats.map(beat => MOVES[beat[side].move]?.kind === 'guard')
    assert.ok(guards.includes(true))
    assert.ok(!guards.some((guard, i) => guard && guards[i + 1]))
  }
})

test('the crowd forgives three passive beats, then throws cheese', () => {
  assert.deepEqual([12, 13, 16, 17].map(patience), [3, 1, 1, 0])
  const beats = fight(script('charge'), script('charge')).beats.map(({ a }) => a)
  assert.deepEqual(
    beats.slice(0, 5).map(({ boo = 0 }) => boo),
    [0, 0, 0, BOO, BOO],
  )
  assert.deepEqual(
    beats.slice(0, 4).map(({ stall, patience }) => [stall, patience]),
    [
      [1, 3],
      [2, 3],
      [3, 3],
      [4, 3],
    ],
  )
  assert.equal(beats[4].hp, HP - 2 * BOO)
})

test('an attack that is blocked still counts as fighting', () => {
  const { beats } = fight(script('cheese_throw', 'charge'), script('block', 'charge'))
  assert.equal(beats[0].a.result, 'blocked')
  assert.ok(beats.slice(0, 4).every(({ a }) => !('boo' in a)))
  assert.deepEqual([beats[0].a.stall, beats[0].b.stall], [undefined, 1])
})

test('cheese from the crowd spoils a snack', () => {
  const { a } = beatOf(4, script('charge', 'charge', 'charge', 'nibble'), script('charge'))
  assert.deepEqual([a.result, a.boo], ['interrupted', BOO])
})

test('cheese from the crowd never knocks anybody out', () => {
  for (let round = 1; round <= 6; round++) {
    const { ko, beats } = fight(script('charge', 'dodge'), script('charge', 'dodge'), round)
    assert.equal(ko, false)
    assert.equal(beats.length, BEATS + OVERTIME)
    assert.ok(both(beats).every(({ hp }) => hp > 0))
  }
})

test('the meltdown multiplies damage and cheese, and overtime ends the round', () => {
  assert.deepEqual([1, 12, 13, 14, 15, 16, 17, 20].map(heat), [1, 1, 1.5, 2, 2.5, 3, 4, 4])
  const { beats } = fight(script('charge'), script('charge'))
  assert.deepEqual(
    beats.slice(11, 13).map(({ heat }) => heat),
    [undefined, 1.5],
  )
  // Halves round to the even number: 5 * 1.5 = 7.5 becomes 8, and 5 * 2.5 = 12.5 becomes 12.
  assert.deepEqual(
    beats.slice(12, 16).map(({ a }) => a.boo),
    [8, 10, 12, 15],
  )
})

test('without a card both play scrap, and it hits', () => {
  const { beats } = fight([], [])
  assert.deepEqual([...new Set(both(beats).map(({ move }) => move))], ['scrap'])
  assert.deepEqual([beats[0].a.result, beats[0].a.dmg, beats[0].a.card], ['hit', MOVES.scrap.dmg, null])
})

test('a sidestep slips an attack in the old lane, but a kick reaches it', () => {
  const against = attack => beatOf(1, script('sidestep'), script(attack))
  assert.equal(against('cheese_throw').a.result, 'slipped')
  assert.equal(against('kick').b.result, 'hit')
})

test('both fighters sidestep to their own right first', () => {
  assert.equal(beatOf(1, script('sidestep'), script('charge')).a.z, 1)
  assert.equal(beatOf(1, script('charge'), script('sidestep')).b.z, -1)
})

test('a sidestep escapes one beat: the next attack finds the lane', () => {
  for (const attack of ['jump_kick', 'jab', 'uppercut', 'cheese_throw']) {
    const { beats } = fight(script('sidestep', 'charge'), script(attack))
    assert.equal(beats[0].b.result, 'whiff', attack)
    assert.equal(beats[1].a.z, beats[1].b.z, attack)
  }
})

test('scrap finds the lane too', () => {
  const { a, b } = beatOf(2, script('sidestep', 'charge'), [
    gate('A2', [['beat == 1', 'up']], 'left'),
    move('A1', 'charge', 'down'),
  ])
  assert.deepEqual([b.move, a.z, b.z], ['scrap', 1, 1])
})

test('two fighters who chase each other from different lanes meet in the middle', () => {
  const { a, b } = beatOf(2, script('sidestep', 'dash'), script('sidestep', 'dash'))
  assert.deepEqual([a.z, b.z], [0, 0])
})

test('a sidestep slips nothing if the attack would have missed anyway', () => {
  const { a, b } = beatOf(2, script('fly', 'sidestep'), script('charge', 'jab'))
  assert.deepEqual([b.result, a.result], ['whiff', null])
})

test('low and middle attacks pass below a flier, a throw brings it down', () => {
  const against = attack => beatOf(2, script('fly', 'nibble'), script('charge', attack))
  for (const attack of ['jab', 'sweep', 'kick', 'grab', 'jump_kick']) assert.equal(against(attack).b.result, 'whiff')
  assert.equal(against('cheese_throw').b.result, 'hit')
  assert.equal(against('cheese_throw').a.air, false)
})

test('any attack ends the flight', () => {
  for (const attack of ['uppercut', 'cheese_throw']) {
    const { a } = beatOf(2, script('fly', attack), script('charge'))
    assert.deepEqual([a.result, a.dive, a.air], ['hit', true, false])
  }
})

test('power adds damage, and a round starts with one level less than its number', () => {
  const first = round => beatOf(1, script('cheese_throw'), script('grab'), round).a
  const { dmg } = MOVES.cheese_throw
  assert.equal(first(1).dmg, dmg)
  assert.equal(first(6).dmg, Math.round(dmg * (1 + 5 * POWER_HIT)))
  assert.equal(first(6).power, 5)
})

test('the limit breaks once per round', () => {
  const { beats } = fight(script('jab', 'kick'), script('charge'), 6)
  assert.equal(beats.filter(({ b }) => b.limit).length, 1)
})

test('after a double knockout, less damage beyond zero wins', () => {
  const doubles = randomFights(seeded(2), 1000, { boardRounds: 1, round: 6 }).filter(({ hp }) => hp[0] + hp[1] === 0)
  assert.ok(doubles.length > 0)
  for (const { winner, ko, beyond } of doubles) {
    const [a, b] = beyond
    assert.equal(winner, a === b ? null : a < b ? 'a' : 'b')
    assert.equal(ko, winner !== null)
  }
})

test('calc explains every point of damage', () => {
  const factors = new Set()
  const random = seeded(6)
  for (let round = 1; round <= 6; round++) {
    for (const { beats } of randomFights(random, 40, { boardRounds: round, round })) {
      for (const { dmg, calc } of both(beats)) {
        assert.equal(Boolean(calc), dmg > 0)
        if (!calc) continue
        Object.keys(calc.by).forEach(name => factors.add(name))
        const product = Object.values(calc.by).reduce((all, factor) => all * factor, calc.base)
        assert.ok(Math.abs(Math.max(1, product) - dmg) <= 0.6)
      }
    }
  }
  assert.deepEqual([...factors].sort(), ['heat', 'late', 'power', 'wear'])
})

test('a move without a blow worked if it took no damage', () => {
  const { beats } = fight(script('charge', 'block'), script('charge', 'dash'))
  const charges = beats.map(({ a }) => a).filter(({ move }) => move === 'charge')
  assert.ok(charges.some(({ worked }) => worked))
  for (const { worked, boo } of charges) assert.equal(worked, !boo)
})

test('a parry or a sidestep that catches nothing did not work', () => {
  for (const idle of ['parry', 'sidestep']) assert.equal(beatOf(1, script(idle), script('charge')).a.worked, false)
})

test('a fight changes neither of its boards', () => {
  const board = Object.freeze(randomBoard(seeded(9), 6).map(Object.freeze))
  assert.deepEqual(runRound(board, board, 6), runRound(board, board, 6))
})

test('the beam reaches across the ring, a counter catches it, and old matches keep the old one', () => {
  const beam = [{ at: 'A2', move: 'fondue', out: 'right' }]
  const first = (theirs, version) => runRound(cleanBoard(beam), cleanBoard(theirs), 1, { version }).beats[0]
  const away = [{ at: 'A2', move: 'charge', out: 'right' }]
  assert.deepEqual([first(away).a.result, first(away).a.dmg], ['hit', 24], 'from the start tiles')
  assert.equal(first(away, 4).a.result, 'whiff', 'under the rules before')
  for (const [move, result] of [
    ['parry', 'parried'],
    ['block', 'blocked'],
    ['dodge', 'dodged'],
    ['sidestep', 'whiff'],
    ['fly', 'hit'],
  ])
    assert.equal(first([{ at: 'A2', move, out: 'right' }]).a.result, result, move)
  assert.throws(() => first(away, 2), RangeError)
})

test('even on the last beat of the last round the beam alone does not fell a healthy rival', () => {
  const power = 1 + POWER_HIT * (ROUNDS - 1)
  assert.ok(MOVES.fondue.dmg * power * Math.max(...HEAT) < HP)
})

test('a puppet stands still, does what it is told on a beat, and keeps the rules', () => {
  const mine = cleanBoard([{ at: 'A2', move: 'jab', out: 'right' }])
  const theirs = cleanBoard([{ at: 'A2', move: 'kick', out: 'right' }])
  const with_ = puppet => runRound(mine, theirs, 1, { explain: true, puppet: { seat: 'b', ...puppet } })
  const still = with_({ still: true })
  assert.ok(still.beats.every(({ b }) => b.move === 'idle' && b.dmg === 0 && !b.boo && b.puppet))
  assert.equal(still.winner, 'a')
  const told = with_({ still: true, moves: { 2: 'block', 3: 'block', 4: 'uppercut' } })
  assert.deepEqual(
    told.beats.slice(0, 4).map(({ b }) => b.move),
    ['idle', 'block', 'idle', 'uppercut'],
  )
  assert.equal(told.beats[2].b.refused, 'guarded last beat')
  const some = with_({ moves: { 1: 'grab' } })
  assert.deepEqual([some.beats[0].b.move, some.beats[1].b.move], ['grab', 'kick'], 'the rest comes from the board')
  const swept = runRound(cleanBoard([{ at: 'A2', move: 'sweep', out: 'right' }]), [], 1, {
    puppet: { seat: 'b', still: true, moves: Object.fromEntries(told.beats.map((_, i) => [i + 1, 'charge'])) },
  })
  const down = swept.beats.findIndex(({ b }) => b.stunned)
  assert.equal(swept.beats[down + 1].b.move, 'stunned', 'a puppet can be knocked down too')
})
