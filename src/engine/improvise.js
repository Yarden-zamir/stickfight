import { CARDS, GATES, START } from './constants.js'
import { CELLS, budget, exits, neighbours } from './board.js'

const TESTS = [
  'distance <= 2',
  'distance > 3',
  'my_hp < opp_hp',
  'my_power >= 5',
  'opp_air == true',
  'lane_gap > 0',
  'opp_stunned == true',
  'opp_last in block,parry',
  'opp_last in jab,kick,jump_kick',
  'opp_last == charge',
  'opp_repeats >= 2',
  'visits == 0',
  'opp_power > my_power',
]
const STRAY = 0.15 // how often a cell counts as a good spot although no pipe leads there

/**
 * Random but sensible new cards for a board: they go where pipes already point, or cover an old card.
 * The house plays them. `random` is a function like Math.random.
 */
export function improvise(cards, round, random) {
  const pick = list => list[Math.floor(random() * list.length)]
  const shuffle = list => {
    const rest = [...list]
    return list.map(() => rest.splice(Math.floor(random() * rest.length), 1)[0])
  }

  const layMove = at => {
    const sides = sidesOf(at)
    const card = { at, move: pick(CARDS), out: pick(sides) }
    const miss = pick(sides)
    return miss === card.out ? card : { ...card, miss }
  }
  const layGate = at => {
    const [otherwise, ...sides] = shuffle(sidesOf(at))
    const tests = shuffle(TESTS).slice(0, pick([1, 2]))
    const branches = sides.slice(0, tests.length).map((go, i) => ({ test: tests[i], go }))
    return { at, if: branches, else: otherwise }
  }

  const added = []
  const findSpot = () => {
    const top = new Map([...cards, ...added].map(card => [card.at, card]))
    if (!top.has(START)) return START
    const piped = new Set([...top.values()].flatMap(leadsTo))
    const free = CELLS.filter(cell => !added.some(card => card.at === cell))
    const good = free.filter(cell => piped.has(cell) || random() < STRAY)
    return pick(good.length ? good : free)
  }

  const gates = pick([0, GATES])
  const kinds = Array.from({ length: budget(round) + gates }, (_, i) => (i < gates ? layGate : layMove))
  for (const lay of shuffle(kinds)) added.push(lay(findSpot()))
  return added
}

/** The sides of a cell that do not lead off the board. */
const sidesOf = cell => Object.keys(neighbours(cell)).filter(side => neighbours(cell)[side])

/** The cells that the pipes of a card point at. */
function leadsTo(card) {
  return exits(card)
    .map(([, side]) => neighbours(card.at)[side])
    .filter(Boolean)
}
