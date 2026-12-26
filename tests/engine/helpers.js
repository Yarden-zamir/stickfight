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

const SIDE = { u: 'up', d: 'down', l: 'left', r: 'right' }
/** Six hands, one per line. A move is `A2 jab r`, with a way out for a miss `A2 jab r l`, a gate `A2 if test ? u : r`. */
const plan = text =>
  text
    .trim()
    .split('\n')
    .map(line =>
      line.split(', ').map(card => {
        const [at, name, out, miss] = card.trim().split(' ')
        if (name !== 'if') return move(at, name, SIDE[out], SIDE[miss])
        const [, test, go, otherwise] = /if (.+) \? (\w) : (\w)/.exec(card)
        return gate(at, [[test, SIDE[go]]], SIDE[otherwise])
      }),
    )

/** Whole matches laid by hand, the same whatever the rival does: rings that only hit. */
export const RINGS = {
  /** What somebody lays who only wants to hit: attacks in a ring that grows. */
  brawl: plan(`
    A2 jab r, B2 kick u, B1 grab l, A1 uppercut d
    B1 jump_kick r, C1 sweep d, C2 grab l
    B2 uppercut d, B3 kick l, A3 cheese_throw u
    A2 grab r, A3 jab u, B3 fondue l
    B2 kick r, C2 uppercut d, C3 jab l
    A2 jump_kick r, B3 grab l, A3 kick u`),
  /** Never leaves its four cells, and lays the same strong attacks in a new order. */
  small: plan(`
    A2 jump_kick r, B2 uppercut u, B1 kick l, A1 grab d
    A2 kick r, B2 grab u, B1 uppercut l
    A1 jump_kick d, A2 uppercut r, B2 kick u
    B1 fondue l, A1 grab d, A2 jump_kick r
    B2 uppercut u, B1 kick l, A1 cheese_throw d
    A2 grab r, B2 fondue u, B1 uppercut l`),
  /** Only ever grows, so everything that was there stays in its place. */
  wide: plan(`
    A2 kick r, B2 grab u, B1 uppercut l, A1 jab d
    B1 jump_kick r, C1 uppercut d, C2 kick l
    C1 cheese_throw r, D1 grab d, D2 uppercut l
    B2 jab d, B3 uppercut l, A3 jump_kick u
    D2 sweep d, D3 uppercut l, C3 kick u
    A2 uppercut r, C3 fondue l, B3 grab l`),
  /** From afar, and one hard punch. */
  thrower: plan(`
    A2 cheese_throw u, A1 uppercut r, B1 jab d, B2 grab l
    A1 fondue r, B1 cheese_throw d, B2 uppercut l
    A2 jump_kick u, A1 cheese_throw r, B1 uppercut d
    B2 fondue d, B3 uppercut l, A3 kick u
    A2 cheese_throw u, B1 kick d, B2 grab l
    A1 uppercut r, B1 fondue d, A2 jab u`),
}

/** Matches laid by hand that ask, guard and change their ways: honest, varied play. */
export const DESIGNS = {
  careful: plan(`
    A2 jump_kick r u, B2 if distance > 3 ? r : u, B1 uppercut l d, C2 cheese_throw u l, A1 parry d
    C1 nibble l d, B1 if opp_last in block,parry ? l : r, A1 grab d, A2 kick r d
    A3 sidestep r u, B3 uppercut u, C1 if my_hp <= 60 ? r : l, D1 nibble l
    B2 fondue r, C2 block u, A2 if opp_air == true ? r : d, A3 sweep r u
    D1 dodge d, D2 uppercut l, C1 if beat >= 13 ? l : r, B1 kick l
    A2 cheese_throw r d, C2 grab u, B2 if distance <= 2 ? u : r, A1 uppercut d`),
  bold: plan(`
    A2 cheese_throw r d, B2 grab u l, B1 charge l, A1 uppercut d, A3 if distance <= 2 ? r : u
    B3 sweep u, B2 uppercut r u, C2 parry l, B1 if opp_stunned == true ? l : d
    A1 jump_kick d, B1 charge r, C1 fondue d, A2 if my_power >= 5 ? r : u
    A2 kick d r, A3 dodge r, B3 uppercut u, B2 if my_hp <= 60 ? r : u
    C2 nibble u, C1 cheese_throw l, B1 grab l, A3 if opp_repeats >= 2 ? r : u
    B3 parry u, B2 uppercut u r, A2 jump_kick r d, B1 if beat >= 13 ? r : l`),
}
