import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanCards, devise, exits, improvise, neighbours, runRound } from '../../src/engine/index.js'
import { guess, levelFor, spar, sparText } from '../../src/web/play/sparring.js'
import { createDraft } from '../../src/web/play/draft.js'
import { seeded } from '../engine/helpers.js'
import { createTrial } from '../../src/web/play/trial.js'

const row = (...moves) =>
  cleanCards(
    moves.map((move, i) => ({ at: 'ABCD'[i] + 2, move, out: 'right' })),
    1,
  )
const side = { name: 'Brie', cheese: 0 }
const matchOf = (id, change) => ({ match: id, round: 1, pot: 0, boards: { a: [], b: [] }, a: side, b: side, ...change })
const HANDS = 10
const IDS = Array.from({ length: 12 }, (_, n) => `match-${n}`)

/** The guesses do not depend on the board that is tried, and a hard one takes long to think of. */
const guesses = new Map()
function guessed(match, me, level) {
  const key = `${match.match} ${me} ${level}`
  if (!guesses.has(key)) guesses.set(key, guess(match, me, level))
  return guesses.get(key)
}

/** How often a board wins against the guesses of many matches, from both sides. */
function share(mine, level) {
  let wins = 0
  let fights = 0
  for (const id of IDS)
    for (const me of ['a', 'b']) {
      const match = matchOf(id)
      const done = spar(match, me, mine, guessed(match, me, level))
      wins += done.wins
      fights += done.rounds.length
    }
  return wins / fights
}

test('a basic board does not win against a guess, although it beats an empty board', () => {
  for (const board of [row('jab'), row('uppercut'), row('jab', 'kick')]) {
    assert.equal(runRound(board, [], 1).winner, 'a')
    assert.ok(share(board, 'normal') < 0.55, 'normal')
    assert.ok(share(board, 'hard') < 0.55, 'hard')
    assert.ok(share(board, 'easy') > share(board, 'hard'), 'easy is easier')
  }
})

test('the levels are clearly apart, and what they lay has a purpose', () => {
  const random = seeded(3)
  const won = { easy: 0, normal: 0, hard: 0 }
  for (let n = 0; n < 20; n++) {
    const add = (board, round) => [...board, ...cleanCards(devise(board, round, random), round)]
    const boards = { a: add(add([], 1), 2), b: add(add([], 1), 2) }
    const tried = Array.from({ length: HANDS }, () => add(boards.a, 3))
    const match = matchOf(`level-${n}`, { round: 3, boards })
    for (const level of Object.keys(won)) {
      const guesses = guess(match, 'a', level)
      for (const mine of tried) won[level] += spar(match, 'a', mine, guesses).wins / HANDS
      for (const board of guesses) {
        const laid = new Set(board.map(card => card.at))
        for (const card of board.filter(card => card.round === 3))
          for (const [, way] of exits(card)) assert.ok(laid.has(neighbours(card.at)[way]), 'no pipe into nothing')
      }
    }
  }
  assert.ok(won.easy >= won.normal + 8, `easy ${won.easy.toFixed()}, normal ${won.normal.toFixed()} of 100`)
  assert.ok(won.normal >= won.hard + 5, `normal ${won.normal.toFixed()}, hard ${won.hard.toFixed()} of 100`)
})

test('a designed board still wins', () => {
  const board = cleanCards(
    [
      { at: 'A2', move: 'nibble', out: 'right', miss: 'up' },
      { at: 'B2', move: 'cheese_throw', out: 'up', miss: 'left' },
      { at: 'B1', move: 'jab', out: 'left', miss: 'down' },
      { at: 'A1', move: 'parry', out: 'down' },
    ],
    1,
  )
  assert.ok(share(board, 'easy') > 0.5)
})

test('a guess adds a legal hand to the known cards, stays the same, and knows nothing of the new cards', () => {
  const known = row('jab', 'kick')
  const match = matchOf('one', { round: 2, boards: { a: row('sweep'), b: known } })
  for (const level of ['easy', 'normal', 'hard']) {
    const boards = guess(match, 'a', level)
    assert.equal(boards.length, 5)
    assert.deepEqual(guess(match, 'a', level), boards)
    for (const board of boards) {
      assert.deepEqual(board.slice(0, 2), known)
      assert.equal(board.filter(card => card.move).length, 5)
    }
  }
})

test('without a choice nobody fights back', () => {
  const later = matchOf('one', { boards: { a: [], b: row('jab') } })
  assert.equal(levelFor(matchOf('one'), 'a', 'known'), 'still')
  assert.equal(levelFor(later, 'a', 'known'), 'known')
  assert.equal(levelFor(later, 'b', 'known'), 'still')
  for (const odd of [undefined, 'toString', 'nonsense']) assert.equal(levelFor(later, 'a', odd), 'still')
})

test('the line says how many guesses fall, and the usual result is shown first', () => {
  const match = matchOf('one')
  const tried = spar(match, 'a', row('jab'), [[], row('jab', 'kick', 'sweep', 'grab'), []])
  assert.equal(tried.rounds[0].winner, tried.mostly ? 'a' : 'b')
  const { text } = sparText('hard', tried, tried.rounds[0], 'a')
  assert.match(text, /^You beat [0-3] of 3 hard guesses. In this one: (you|nobody|a draw|both)/)
  for (const round of tried.rounds) assert.match(sparText('hard', tried, round, 'a').text, /you (win|lose)|a draw/i)
  assert.match(sparText('known', tried, tried.rounds[0], 'a').text, /^Without their new cards: /)
})

test('the rival of a test stays the same one while the player steers them', () => {
  const laid = improvise([], 1, () => 0.4)
  const side = { name: 'Brie', cheese: 0 }
  const match = { match: 'steer', round: 2, pot: 0, boards: { a: laid, b: laid }, a: side, b: side }
  const draft = createDraft({ round: 2, laid })
  draft.lay('C1', 'kick')
  let shown = null
  const trial = createTrial({
    el: null,
    memory: { read: () => 'easy', write() {} },
    scene: () => ({ match, me: 'a', draft }),
    onPreview: round => (shown = round),
    onHold() {},
    onTest() {},
    onOpen() {},
    draw() {},
  })
  const { commands } = trial
  for (let turn = 0; turn < 5; turn++) {
    commands.try()
    const rival = shown.decks.b
    for (const move of ['nibble', 'block', 'fondue', '']) {
      commands.foe(move)
      assert.equal(shown.decks.b, rival, `guess ${turn}, ${move || 'left alone'}`)
    }
  }
  trial.end()
  assert.equal(trial.verdict, null, 'after the test the line says what comes next')
})
