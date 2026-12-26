import assert from 'node:assert/strict'
import { test } from 'node:test'
import { holds, parseCondition } from '../../src/engine/conditions.js'
import {
  CARDS,
  ROUNDS,
  START,
  carryOn,
  cleanBoard,
  cleanCards,
  devise,
  exits,
  isGate,
  isMelee,
  neighbours,
  runRound,
  simulate,
} from '../../src/engine/index.js'
import { RINGS, fight, gate, move, played, randomBoard, seeded } from './helpers.js'

const firstMoves = (count, ...boards) => played(fight(...boards)).slice(0, count)
const refuses = (cards, round) =>
  assert.throws(() => cleanCards(cards, round), { name: 'BadCard' }, JSON.stringify(cards))

test('a gate checks its tests in order and takes no beat', () => {
  const board = [
    gate(
      'A2',
      [
        ['distance > 9', 'right'],
        ['distance > 3 and my_power >= 0', 'up'],
      ],
      'down',
    ),
    move('A1', 'dash', 'up'),
    move('A3', 'jab', 'down'),
  ]
  const { beats } = fight(board)
  assert.deepEqual([beats[0].a.move, beats[1].a.move], ['dash', 'jab'])
  assert.deepEqual(beats[0].a.path, [
    { card: null },
    { card: 0, exit: 1, saw: { distance: 4, my_power: 0 } },
    { card: 1, exit: null },
  ])
})

test('the spark leaves through miss when the move did not work', () => {
  const board = opener => [move('A2', opener, 'up', 'down'), move('A1', 'jab'), move('A3', 'charge')]
  assert.deepEqual(firstMoves(2, board('sweep'), [move('A2', 'charge')]), ['sweep', 'charge']) // too far away
  assert.deepEqual(firstMoves(2, board('cheese_throw'), [move('A2', 'charge')]), ['cheese_throw', 'jab'])
})

test('a block works only when it blocks something', () => {
  const board = [move('A2', 'block', 'up', 'down'), move('A1', 'jab'), move('A3', 'charge')]
  assert.deepEqual(firstMoves(2, board, [move('A2', 'cheese_throw')]), ['block', 'jab'])
  assert.deepEqual(firstMoves(2, board, [move('A2', 'charge')]), ['block', 'charge'])
})

test('visits count how often the spark came through a gate', () => {
  const board = [gate('A2', [['visits == 0', 'up']], 'down'), move('A1', 'charge', 'up'), move('A3', 'dash', 'down')]
  assert.deepEqual(firstMoves(3, board), ['charge', 'dash', 'dash'])
})

test('an impossible move is passed through, and the path says why', () => {
  const { a } = fight([move('A2', 'fly'), move('B2', 'fly'), move('C2', 'jab')]).beats[1]
  assert.deepEqual([a.move, a.path[1].why], ['jab', 'already flying'])
})

test('a route without a playable move runs back to START and plays scrap', () => {
  const loop = [gate('A2', [['distance > 0', 'right']]), gate('B2', [['distance > 0', 'left']])]
  const { a } = fight(loop).beats[0]
  assert.equal(a.move, 'scrap')
  assert.deepEqual(
    a.path.map(({ card }) => card),
    [null, 0, 1, null],
  )
  assert.deepEqual(fight([]).beats[0].a.path, [{ card: null }])
})

test('a stunned fighter loses the beat, and the spark stays where it is', () => {
  const board = [move('A2', 'charge'), move('B2', 'fly', 'right', 'up'), move('C2', 'dash'), move('B1', 'nibble')]
  const { beats } = fight(board, [move('A2', 'dash'), move('B2', 'sweep'), move('C2', 'charge')])
  const stunned = beats.findIndex(({ a }) => a.move === 'stunned')
  assert.ok(stunned > 0)
  assert.deepEqual(beats[stunned].a.path, [])
  assert.equal(beats[stunned + 1].a.path[0].card, beats[stunned - 1].a.card)
})

test('a new card covers an old one', () => {
  const board = [...cleanCards([move('A2', 'jab')]), ...cleanCards([move('A2', 'dash')], 2)]
  assert.deepEqual(firstMoves(1, board), ['dash'])
})

test('could always names the played card', () => {
  const random = seeded(8)
  for (let i = 0; i < 60; i++) {
    for (let round = 1; round <= ROUNDS; round++) {
      const boards = [randomBoard(random, round), randomBoard(random, round)]
      for (const { a, b } of runRound(...boards, round, { explain: true }).beats)
        for (const { move, card, could } of [a, b]) if (move !== 'stunned') assert.ok(could.includes(card))
    }
  }
})

test('bad cards are refused', () => {
  const test = 'distance > 1'
  const bad = [
    [move('A2', 'jab'), move('A2', 'kick')],
    ['A1', 'A2'].map(at => gate(at, [[test, 'up']])),
    [move('B4', 'jab')],
    [move('B2', 'nuke')],
    [move('B2', 'scrap')],
    [move('B2', 'toString')],
    [move('B2', ['jab'])],
    [move('B2', 'jab', 'north')],
    [move('B2', 'jab', 'constructor')],
    [move('B2', 'jab', ['up'])],
    [move('B2', 'jab', 'up', 'x')],
    [move(['B2'], 'jab')],
    [gate('B2', [])],
    [gate('B2', Array(4).fill([test, 'up']))],
    [{ at: 'B2', if: test, else: 'up' }],
    [{ ...move('B2', 'jab'), when: [] }],
    [{ ...move('B2', 'jab'), name: 'x', toString: 1 }],
    [{ at: 7 }],
    [{ at: { toString: 1 } }],
    [null],
    null,
  ]
  bad.forEach(cards => refuses(cards))
})

test('a player lays four cards in round one and three in every later one', () => {
  const cards = ['A1', 'A2', 'A3', 'B1', 'B2'].map(at => move(at, 'jab'))
  assert.equal(cleanCards(cards.slice(0, 4), 1).length, 4)
  assert.equal(cleanCards(cards.slice(0, 3), 2).length, 3)
  refuses(cards, 1)
  refuses(cards.slice(0, 4), 2)
})

test('bad conditions are refused', () => {
  const bad = ['hp < 3', 'distance < x', 'my_last > jab', 'distance < 2 or', 'my_result == nice', 'my_hp < opp_air']
  const odd = [5, null, '', 'opp_last == constructor', 'constructor == 1', 'distance == 1'.padEnd(161)]
  const long = Array(5).fill('distance > 1').join(' and ')
  for (const test of [...bad, ...odd, long]) refuses([gate('B2', [[test, 'up']])])
})

test('"and" binds tighter than "or", and number fields compare with each other', () => {
  const view = { distance: 3, my_hp: 40, opp_hp: 60, opp_air: true, my_result: 'hit', opp_repeats: 2 }
  const cases = {
    'distance <= 2 or opp_air == true': true,
    'opp_air == true or distance == 3 and my_hp == 1': true,
    'my_hp < opp_hp': true,
    'my_hp >= opp_hp': false,
    'my_result in hit,parry': true,
    'my_result != hit': false,
    'opp_repeats >= 3 or distance == 4': false,
  }
  for (const [text, expected] of Object.entries(cases)) assert.equal(holds(parseCondition(text), view), expected, text)
})

test('a clean board keeps the round of its cards and can be cleaned again', () => {
  const board = randomBoard(seeded(4), ROUNDS)
  assert.deepEqual(cleanBoard(board), board)
  assert.equal(cleanBoard([move('A2', 'jab')])[0].round, 1)
  const full = Array.from({ length: 25 }, () => move('A2', 'jab'))
  assert.equal(cleanBoard(full).length, 25)
  assert.throws(() => cleanBoard([...full, move('A2', 'jab')]), { message: 'a board is a list of up to 25 cards' })
  assert.throws(() => cleanBoard([board[0], { ...board[1], at: 'Z9' }]), { message: /^card 2: bad cell 'Z9'/ })
})

test('one gate a round is free: it comes on top of the moves and never replaces one', () => {
  const moves = ['A2', 'B2', 'C2', 'D2'].map(at => move(at, 'jab'))
  const free = gate('A1', [['distance > 3', 'right']], 'down')
  assert.equal(cleanCards([...moves, free], 1).length, 5)
  assert.throws(() => cleanCards([...moves, move('D3', 'jab')], 1), { message: /^at most 4 moves this round/ })
  assert.throws(() => cleanCards([free, { ...free, at: 'B1' }], 1), { message: 'at most 1 gate per round' })
  assert.throws(() => cleanCards([...moves, free], 2), { message: /up to 3 moves this round, plus 1 free gate/ })
})

test('improvised cards are always legal and begin at START', () => {
  const random = seeded(5)
  const used = new Set()
  for (let i = 0; i < 300; i++) {
    const board = randomBoard(random, ROUNDS) // checks the cards of every round
    assert.equal(board.filter(card => card.move).length, 19)
    assert.equal(board[0].at, START)
    board.forEach(card => used.add(card.move ?? 'gate'))
  }
  assert.deepEqual([...used].sort(), [...CARDS, 'gate'].sort())
})

test('devised cards have a purpose: a legal full hand, a gate with two ways, and no pipe into nothing', () => {
  const random = seeded(6)
  let cards = 0
  let reached = 0
  for (let i = 0; i < 200; i++) {
    const board = []
    for (let round = 1; round <= ROUNDS; round++) {
      const hand = cleanCards(devise(board, round, random), round)
      board.push(...hand)
      const top = new Map(board.map(card => [card.at, card]))
      const next = card => exits(card).map(([, side]) => neighbours(card.at)[side])
      const gates = hand.filter(isGate)
      assert.deepEqual([hand.length - gates.length, gates.length], [round === 1 ? 4 : 3, 1])
      assert.equal(new Set(next(gates[0])).size, 2, 'the gate has two ways')
      for (const card of hand) for (const cell of next(card)) assert.ok(top.has(cell), `${card.at} leads to a card`)
      const route = new Set([START])
      for (const at of route) next(top.get(at)).forEach(cell => top.has(cell) && route.add(cell))
      cards += hand.length
      reached += hand.filter(card => route.has(card.at)).length
    }
  }
  assert.ok(reached / cards > 0.99, `${reached} of ${cards} cards are reached`)
})

test('simulate tells the fight from my side, with cells instead of card numbers', () => {
  const mine = [
    gate('A2', [['distance > 3', 'up']], 'down'),
    move('A1', 'cheese_throw', 'down'),
    move('A3', 'jab', 'up'),
  ]
  const one = simulate(mine, [move('A2', 'charge')], 1)
  const other = simulate([move('A2', 'charge')], mine, 1)
  assert.deepEqual([one.result, other.result], ['won', 'lost'])
  assert.deepEqual([one.your_hp, one.opponent_hp], [other.opponent_hp, other.your_hp])
  assert.equal(simulate([], [], 1).result, 'draw')
  const { you } = one.beats[0]
  assert.equal(you.at_cell, 'A1')
  assert.deepEqual(you.path, [{ at: 'START' }, { at: 'A2', exit: 0, saw: { distance: 4 } }, { at: 'A1' }])
  for (const round of [0, 7, 1.5, '1'])
    assert.throws(() => simulate([], [], round), { message: 'round must be 1 to 6' })
})

test('whoever goes round a loop carries on: a legal hand of their kind of moves that keeps the spark going', () => {
  const random = seeded(8)
  const board = cleanBoard(RINGS.brawl[0])
  for (let i = 0; i < 200; i++) {
    const hand = cleanCards(carryOn(board, board, 2, random), 2)
    const top = new Map([...board, ...hand].map(card => [card.at, card]))
    assert.equal(hand.length, 3)
    for (const card of hand) {
      assert.ok(isMelee(card.move) || ['cheese_throw', 'fondue'].includes(card.move), card.move)
      assert.ok(top.has(neighbours(card.at)[card.out]), 'no pipe into nothing')
    }
  }
})
