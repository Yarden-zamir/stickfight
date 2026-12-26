// Measures the guessed rivals of "Try it". Not a test: it prints a table.
// node tests/engine/guesses.mjs [matches] [sparring.js to measure]
import { resolve } from 'node:path'
import { cleanCards, devise, exits, improvise, isGate, neighbours, runRound } from '../../src/engine/index.js'
import { DESIGNS, RINGS, seeded } from './helpers.js'

const [, , count = 6, file = 'src/web/play/sparring.js'] = process.argv
const { LEVELS, guess, spar } = await import(resolve(file))
const ROUNDS = [1, 3, 6]
const HANDS = 40 // that a good player thinks through

const side = { name: 'Brie', cheese: 0 }
const random = seeded(11)
/** The best of some hands against hands that the rival may lay. */
function thoughtful(mine, theirs, round) {
  const rivals = Array.from({ length: 5 }, () => [...theirs, ...devise(theirs, round, random)])
  const worth = hand =>
    rivals.reduce((sum, rival) => {
      const { hp, winner } = runRound([...mine, ...hand], rival, round)
      return sum + hp[0] - hp[1] + (winner === 'a' ? 100 : winner ? -100 : 0)
    }, 0)
  const hands = Array.from({ length: HANDS }, () => devise(mine, round, random))
  return hands.map(hand => ({ hand, score: worth(hand) })).reduce((a, b) => (b.score > a.score ? b : a)).hand
}
const PLAYERS = {
  'one jab': (mine, theirs, round) => (round === 1 ? [{ at: 'A2', move: 'jab', out: 'right' }] : []),
  random: (mine, theirs, round) => improvise(mine, round, random),
  sensible: (mine, theirs, round) => devise(mine, round, random),
  thoughtful,
  ring: (mine, theirs, round) => RINGS.brawl[round - 1],
  designed: (mine, theirs, round) => DESIGNS.careful[round - 1],
}

const looks = { cards: 0, reached: 0, ways: 0, dangling: 0 }
function look(board, round) {
  const top = new Map(board.map(card => [card.at, card]))
  const to = card => exits(card).map(([, way]) => neighbours(card.at)[way])
  const seen = new Set(['A2'])
  for (const at of seen) if (top.has(at)) for (const cell of to(top.get(at))) if (cell) seen.add(cell)
  for (const card of board.filter(card => card.round === round)) {
    looks.cards++
    looks.reached += seen.has(card.at)
    looks.ways += to(card).length
    looks.dangling += to(card).filter(cell => !top.has(cell)).length
  }
}

const levels = Object.keys(LEVELS).filter(level => LEVELS[level].tries)
const times = Object.fromEntries(levels.map(level => [level, []]))
console.log(`The player wins, in % of the guesses, in round ${ROUNDS.join(' / ')}`)
for (const [name, lay] of Object.entries(PLAYERS)) {
  const wins = Object.fromEntries(levels.map(level => [level, Object.fromEntries(ROUNDS.map(round => [round, 0]))]))
  for (let n = 0; n < count; n++) {
    const boards = { a: [], b: [] }
    for (let round = 1; round <= 6; round++) {
      const hand = cleanCards(lay(boards.a, boards.b, round), round)
      if (ROUNDS.includes(round))
        for (const level of levels) {
          const match = { match: `m${n}`, round, pot: 0, boards, a: side, b: side }
          const start = performance.now()
          const guesses = guess(match, 'a', level)
          times[level].push(performance.now() - start)
          for (const board of guesses) look(board, round)
          wins[level][round] += spar(match, 'a', [...boards.a, ...hand], guesses).wins / guesses.length / count
        }
      const theirs = cleanCards(thoughtful(boards.b, boards.a, round), round)
      boards.a = [...boards.a, ...hand]
      boards.b = [...boards.b, ...theirs]
    }
  }
  const show = level => ROUNDS.map(round => `${Math.round(100 * wins[level][round])}`.padStart(3)).join(' /')
  console.log(name.padEnd(12), levels.map(level => `${level} ${show(level)}`).join('   '))
}
const percent = (part, whole) => `${Math.round((100 * part) / whole)} %`
console.log(
  `${percent(looks.reached, looks.cards)} of their new cards are within reach, ${percent(looks.dangling, looks.ways)} of the pipes end in an empty cell`,
)
for (const level of levels) {
  const sorted = times[level].sort((one, two) => one - two)
  console.log(`${level}: usually ${sorted[sorted.length >> 1].toFixed(0)} ms, at most ${sorted.at(-1).toFixed(0)} ms`)
}
