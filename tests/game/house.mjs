// Measures the house bot against several kinds of player. Not a test: it prints a table.
// node tests/game/house.mjs [matches] [practice.js to measure]
import { fork } from 'node:child_process'
import { resolve } from 'node:path'
import { CARDS, cleanCards, exits, improvise, isGate, neighbours, runRound } from '../../src/engine/index.js'
import { DESIGNS, RINGS, seeded } from '../engine/helpers.js'
import { memoryStore } from '../site.js'

const [, , count = 120, file = 'src/game/practice.js'] = process.argv
const PROCESSES = 6
const ROUTE = [...['A2', 'B2', 'B1', 'A1'], ...['C1', 'C2', 'C3', 'B3', 'A3', 'D1', 'D2', 'D3']]
const ATTACKS = ['jab', 'kick', 'grab', 'uppercut', 'jump_kick', 'sweep', 'cheese_throw']

/** The best of some random hands against the known board of the house, and against guesses of what comes next. */
const thinker = (tries, guesses) => (mine, theirs, round, random) => {
  const next = Array.from({ length: guesses }, () => [...theirs, ...improvise(theirs, round, random)])
  const rivals = guesses ? next : [theirs]
  const worth = hand =>
    rivals.reduce((sum, rival) => {
      const { hp, winner } = runRound([...mine, ...hand], rival, round)
      return sum + hp[0] - hp[1] + (winner === 'a' ? 100 : winner ? -100 : 0)
    }, 0)
  const hands = Array.from({ length: tries }, () => improvise(mine, round, random))
  return hands.map(hand => ({ hand, score: worth(hand) })).reduce((a, b) => (b.score > a.score ? b : a)).hand
}

const AGAIN = ' again' // all matches on one device, so the house may remember the ones before

const PLAYERS = {
  nobody: () => [],
  beginner: (mine, theirs, round, random) => improvise(mine, round, random),
  /** Lays attacks in a row and nothing else, on new cells as long as there are some. */
  brawler: (mine, theirs, round, random) => {
    const from = round === 1 ? 0 : 4 + 3 * (round - 2)
    return Array.from({ length: round === 1 ? 4 : 3 }, (_, i) => {
      const at = ROUTE[(from + i) % ROUTE.length]
      const to = Object.entries(neighbours(at)).find(([, cell]) => cell === ROUTE[(from + i + 1) % ROUTE.length])
      return {
        at,
        move: ATTACKS[Math.floor(random() * ATTACKS.length)],
        out: to?.[0] ?? (at[0] === 'A' ? 'right' : 'left'),
      }
    })
  },
  'tries a few': thinker(6, 0),
  good: thinker(30, 4),
  'very good': thinker(120, 4),
  ...Object.fromEntries(
    Object.entries({ ...RINGS, ...DESIGNS }).flatMap(([name, plan]) => {
      const lay = (mine, theirs, round) => plan[round - 1]
      return [
        [name, lay],
        [name + AGAIN, lay],
      ]
    }),
  ),
}

/** Cells that some way through the board reaches from START. */
function reachable(board) {
  const top = new Map(board.map(card => [card.at, card]))
  const seen = new Set()
  const visit = cell => {
    if (!top.has(cell) || seen.has(cell)) return
    seen.add(cell)
    for (const [, way] of exits(top.get(cell))) visit(neighbours(cell)[way])
  }
  visit('A2')
  return seen
}

/** How the hand of a round looks: does everything on it have a purpose? */
function judge({ round, beats, decks }) {
  const board = decks.b
  const top = new Map(board.map((card, index) => [card.at, index]))
  const laid = board.flatMap((card, index) => (card.round === round ? [index] : []))
  const inUse = reachable(board)
  const stops = beats.flatMap(({ b }) => b.path ?? [])
  const passed = new Set(stops.map(({ card }) => card))
  const gates = laid.filter(index => isGate(board[index]))
  const ways = laid.flatMap(index => exits(board[index]).map(([, way]) => neighbours(board[index].at)[way]))
  const choice = gates.filter(index => new Set(exits(board[index]).map(([, way]) => way)).size > 1)
  const both = gates.filter(
    index => new Set(stops.filter(({ card }) => card === index).map(({ exit }) => exit)).size > 1,
  )
  return {
    laid: laid.length,
    connected: laid.filter(index => inUse.has(board[index].at)).length,
    used: laid.filter(index => passed.has(index)).length,
    ways: ways.length,
    dangling: ways.filter(cell => !top.has(cell)).length,
    gates: gates.length,
    choice: choice.length,
    both: both.length,
  }
}

async function play(kind, matches, seed, path) {
  const { createPractice } = await import(path)
  const random = seeded(seed)
  const total = { kind, matches, won: 0, drawn: 0, rounds: 0, roundsWon: 0, open: 0, slowest: 0, moves: {} }
  let store = memoryStore()
  for (let n = 0; n < matches; n++) {
    if (!kind.endsWith(AGAIN)) store = memoryStore()
    const practice = createPractice({ store, random })
    const id = await practice.start({ name: 'Ann' })
    let match = await practice.sync(id)
    for (let round = 1; round <= 6; round++) {
      const hand = cleanCards(PLAYERS[kind](match.boards.a, match.boards.b, round, random), round)
      if (round === 6) total.open += Math.abs(match.a.cheese - match.b.cheese) <= 3 + match.pot + 1
      const before = performance.now()
      match = await practice.lock(
        id,
        hand.map(({ round, ...card }) => card),
        '',
        { round },
      )
      total.slowest = Math.max(total.slowest, performance.now() - before)
      const fought = match.rounds.at(-1)
      total.rounds++
      total.roundsWon += fought.winner === 'a' ? 1 : fought.winner ? 0 : 0.5
      for (const [key, value] of Object.entries(judge(fought))) total[key] = (total[key] ?? 0) + value
      for (const move of new Set(fought.beats.map(({ b }) => b.move))) total.moves[move] = (total.moves[move] ?? 0) + 1
    }
    total.won += match.winner === 'a'
    total.drawn += match.winner === null
  }
  return total
}

function add(one, two) {
  const sum = { ...one, moves: { ...one.moves } }
  for (const [key, value] of Object.entries(two)) if (typeof value === 'number') sum[key] += value
  for (const [move, times] of Object.entries(two.moves)) sum.moves[move] = (sum.moves[move] ?? 0) + times
  return { ...sum, slowest: Math.max(one.slowest, two.slowest) }
}

const percent = (part, whole) => `${Math.round((100 * part) / whole)}`

function show(results) {
  console.log(
    `The player wins, in % (${results[0].matches} matches each, ±${percent(0.5, Math.sqrt(results[0].matches))})`,
  )
  for (const { kind, matches, won, drawn, rounds, roundsWon, open, slowest } of results)
    console.log(
      `${kind.padEnd(14)} matches ${percent(won + drawn / 2, matches).padStart(3)}  rounds ${percent(roundsWon, rounds).padStart(3)}  open in round 6 ${percent(open, matches).padStart(3)}  slowest turn ${slowest.toFixed(0)} ms`,
    )
  const all = results.reduce(add)
  console.log(
    `Cards the house lays: ${percent(all.connected, all.laid)} % connected to START, ${percent(all.used, all.laid)} % visited in the fight, ` +
      `${percent(all.dangling, all.ways)} % of the pipes end in an empty cell`,
  )
  console.log(
    `Gates: laid in ${percent(all.gates, all.rounds)} % of the rounds, ${percent(all.choice, all.gates)} % have two ways, ${percent(all.both, all.gates)} % took both ways in the fight`,
  )
  const played = CARDS.map(card => [card, all.moves[card] ?? 0]).sort((one, two) => two[1] - one[1])
  console.log(
    `Rounds that play a card: ${played.map(([card, times]) => `${card} ${percent(times, all.rounds)}`).join(', ')}`,
  )
}

const measure = part =>
  new Promise((done, failed) => {
    const child = fork(new URL(import.meta.url))
    child.on('message', result => (child.disconnect(), done(result)))
    child.on('error', failed)
    child.on('exit', code => code && failed(new Error(`a worker stopped with ${code}`)))
    child.send(part)
  })

if (process.send) {
  process.on('message', async ({ kind, matches, seed, path }) => process.send(await play(kind, matches, seed, path)))
} else {
  const path = resolve(file)
  const parts = Object.keys(PLAYERS).map(kind => ({ kind, matches: Number(count), seed: 7, path }))
  const results = []
  const work = async () => {
    while (results.length < parts.length) {
      const place = results.push(null) - 1
      results[place] = await measure(parts[place])
    }
  }
  await Promise.all(Array.from({ length: PROCESSES }, work))
  show(results)
}
