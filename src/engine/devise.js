// New cards with a purpose, for the house. A gate asks something that its answer is good for, both of its ways lead to a
// card, and every new card lies where the spark can come by. `improvise` lays anything instead.
import { CARDS, GATES, MOVES, START } from './constants.js'
import { budget, isGate, leadsTo, neighbours, sidesOf } from './board.js'

/** What is worth asking, and the moves that make use of a yes. */
const IDEAS = [
  { test: 'distance > 3', answers: ['jump_kick', 'cheese_throw', 'charge', 'dash'] },
  { test: 'distance <= 2', answers: ['grab', 'uppercut', 'sweep', 'jab'] },
  { test: 'opp_air == true', answers: ['uppercut', 'cheese_throw'] },
  { test: 'opp_stunned == true', answers: ['uppercut', 'charge', 'jump_kick'] },
  { test: 'opp_last in block,parry,dodge', answers: ['uppercut', 'kick', 'jump_kick'] }, // nobody guards twice in a row
  { test: 'opp_repeats >= 2', answers: ['parry', 'sidestep', 'block'] },
  { test: 'lane_gap > 0', answers: ['kick'] },
  { test: 'my_power >= 5', answers: ['uppercut', 'fondue', 'grab'] },
  { test: 'my_hp <= 60', answers: ['nibble'] },
  { test: 'beat >= 13', answers: ['uppercut', 'fondue', 'kick'] },
]
const NEW_GROUND = 0.7 // how often a card goes to an empty cell when a pipe leads to one
const PLAN_FOR_MISS = 0.6

const DRAFTS = 8 // a card that covers another one can cut the way to a third, then the hand is laid anew

/** New cards for a board: all moves of the round and the free gate. `random` is a function like Math.random. */
export function devise(cards, round, random) {
  let hand
  for (let n = 0; n < DRAFTS; n++) {
    hand = draft(cards, round, random)
    const reached = route(topOf([...cards, ...hand]))
    if (hand.length === budget(round) + GATES && hand.every(({ at }) => reached.includes(at))) break
  }
  return hand
}

const topOf = cards => new Map(cards.map(card => [card.at, card]))

function draft(cards, round, random) {
  const pick = list => list[Math.floor(random() * list.length)]
  const top = topOf(cards)
  const added = new Map()
  let moves = budget(round)

  const lay = card => {
    top.set(card.at, card)
    added.set(card.at, card)
    if (!isGate(card)) moves--
  }
  /** A move that is not on the board yet, because a move that comes again too soon is weak. */
  const freshMove = (from = CARDS) => {
    const played = new Set([...top.values()].map(card => card.move))
    const fresh = from.filter(move => !played.has(move))
    return pick(fresh.length ? fresh : from)
  }
  const layMove = (at, move = freshMove()) => {
    const [out, miss] = shuffle(sidesOf(at), random)
    lay({ at, move, out, ...(random() < PLAN_FOR_MISS && { miss }) })
  }

  /** Where the spark can come by, and no card of this hand lies yet. */
  const spots = () => {
    const open = route(top).filter(at => !added.has(at))
    const empty = open.filter(at => !top.has(at))
    return empty.length && random() < NEW_GROUND ? empty : open
  }
  const layGate = () => {
    const at = pick(spots())
    const sides = shuffle(
      sidesOf(at).filter(side => !added.has(neighbours(at)[side])),
      random,
    )
    // The other way prefers a card that is there already, so the gate adds a choice to what the board does.
    const known = sides.findLast(side => top.has(neighbours(at)[side])) ?? sides.at(-1)
    const go = sides.find(side => side !== known)
    if (!go) return
    const { test, answers } = pick(IDEAS)
    lay({ at, if: [{ test, go }], else: known })
    layMove(neighbours(at)[go], freshMove(answers))
    if (!top.has(neighbours(at)[known])) layMove(neighbours(at)[known])
  }

  layGate()
  while (moves > 0) {
    const open = spots()
    if (!open.length) break
    layMove(pick(open))
  }
  return [...added.values()].map(card => (isGate(card) ? card : joined(card, top)))
}

/** The cells that the spark can come to from START, also the empty ones where it turns back. */
function route(top) {
  const found = new Set([START])
  for (const at of found) {
    const card = top.get(at)
    if (card) for (const cell of leadsTo(card)) found.add(cell)
  }
  return [...found]
}

/** Pipes to an empty cell turn to a card next to it. */
function joined({ at, move, out, miss }, top) {
  const taken = sidesOf(at).filter(side => top.has(neighbours(at)[side]))
  const turn = (side, other) => (taken.includes(side) ? side : (taken.find(way => way !== other) ?? taken[0] ?? side))
  const way = turn(out, miss)
  const otherwise = miss && turn(miss, way)
  return { at, move, out: way, ...(otherwise && otherwise !== way && { miss: otherwise }) }
}

function shuffle(list, random) {
  const rest = [...list]
  return list.map(() => rest.splice(Math.floor(random() * rest.length), 1)[0])
}

const KIN = 0.5 // how often somebody lays a move that they had before, and not only one of its kind
const CHAINS = 0.7

/**
 * A hand like the ones before it, from somebody whose spark goes round a `loop` on these `cards`: a new way that leaves
 * the loop and comes back to a card, or other moves on the same way.
 */
export function carryOn(cards, loop, round, random) {
  const pick = list => list[Math.floor(random() * list.length)]
  const had = cards.filter(card => !isGate(card)).map(({ move }) => move)
  const kinds = new Set(had.map(kindOf))
  const alike = CARDS.filter(move => kinds.has(kindOf(move)))
  const lay = ({ at, out }) => ({ at, move: pick(random() < KIN ? had : alike), out })
  const top = topOf(cards)
  const chain = random() < CHAINS && detour(top, pick(loop).at, budget(round), random)
  return (chain || shuffle(loop, random).slice(0, budget(round))).map(lay)
}

const kindOf = move => (['strike', 'grab', 'throw', 'ult'].includes(MOVES[move].kind) ? 'attack' : MOVES[move].kind)

/** A random way of so many cells from `at`, that ends in front of another card. Null when it gets stuck. */
function detour(top, at, length, random) {
  const way = []
  while (way.length < length) {
    const last = way.length === length - 1
    const sides = sidesOf(at).filter(side => {
      const next = neighbours(at)[side]
      return !way.some(card => card.at === next) && (!last || top.has(next))
    })
    if (!sides.length) return null
    const out = sides[Math.floor(random() * sides.length)]
    way.push({ at, out })
    at = neighbours(at)[out]
  }
  return way
}
