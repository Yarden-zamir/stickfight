import { cleanBoard, cleanCards, improvise, runRound } from '../../src/engine/index.js'

export const move = (at, name, out = 'right', miss) => ({ at, move: name, out, ...(miss && { miss }) })
export const gate = (at, branches, otherwise = 'right') => ({
  at,
  if: branches.map(([test, go]) => ({ test, go })),
  else: otherwise,
})

// A ring through ten cells that starts at A2 and comes back to it.
const RING = [
  ['A2', 'down'],
  ['A3', 'right'],
  ['B3', 'right'],
  ['C3', 'right'],
  ['D3', 'up'],
  ['D2', 'up'],
  ['D1', 'left'],
  ['C1', 'left'],
  ['B1', 'left'],
  ['A1', 'down'],
]
/** A board that plays these moves in this order, whatever happens, and then starts again. */
export const script = (...moves) => moves.map((name, i) => move(RING[i][0], name, RING[i][1]))

export const fight = (mine, theirs = [], round = 1, options) =>
  runRound(cleanBoard(mine), cleanBoard(theirs), round, options)
/** One beat of a fight, counted from 1. */
export const beatOf = (number, mine, theirs, round) => fight(mine, theirs, round).beats[number - 1]
export const played = (fight, side = 'a') => fight.beats.map(beat => beat[side].move)
export const both = beats => beats.flatMap(beat => [beat.a, beat.b])

/** Random numbers that are the same on every run. */
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A board as it could look after some rounds of random play. */
export function randomBoard(random, rounds) {
  const board = []
  for (let round = 1; round <= rounds; round++) board.push(...cleanCards(improvise(board, round, random), round))
  return board
}
export const randomFights = (random, count, { boardRounds, round }) =>
  Array.from({ length: count }, () =>
    runRound(randomBoard(random, boardRounds), randomBoard(random, boardRounds), round),
  )
