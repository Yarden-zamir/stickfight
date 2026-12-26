// A deck is a board: cards on a grid, joined by pipes. A new card may cover an old one: the top card of a cell counts,
// and nothing ever leaves.
import { CARDS, COLS, EACH, FIRST, GATES, MAX_BRANCHES, MAX_NAME_LENGTH, ROUNDS, ROWS, SIDES } from './constants.js'
import { parseCondition } from './conditions.js'
import { BadCard, asText, cut, quote } from './errors.js'

const GATE_KEYS = ['at', 'name', 'if', 'else']
const MOVE_KEYS = ['at', 'name', 'move', 'out', 'miss']

const column = x => String.fromCharCode(65 + x)

/** All cells, column by column: A1, A2, A3, B1, ... */
export const CELLS = Array.from({ length: COLS * ROWS }, (_, i) => column(Math.floor(i / ROWS)) + ((i % ROWS) + 1))

const NEIGHBOURS = Object.fromEntries(
  CELLS.map((cell, i) => {
    const x = Math.floor(i / ROWS)
    const y = i % ROWS
    const inside = ([dx, dy]) => x + dx >= 0 && x + dx < COLS && y + dy >= 0 && y + dy < ROWS
    const beside = ([dx, dy]) => (inside([dx, dy]) ? column(x + dx) + (y + dy + 1) : null)
    return [cell, Object.fromEntries(Object.entries(SIDES).map(([side, step]) => [side, beside(step)]))]
  }),
)

/** The cells next to a cell: `{ up, down, left, right }`, null off the board. */
export const neighbours = cell => NEIGHBOURS[cell]

/** The sides of a cell that do not lead off the board. */
export const sidesOf = cell => Object.keys(SIDES).filter(side => NEIGHBOURS[cell][side])

/** The cells that the pipes of a card point at. */
export const leadsTo = card =>
  exits(card)
    .map(([, side]) => NEIGHBOURS[card.at][side])
    .filter(Boolean)

export const isGate = card => Object.hasOwn(card, 'if')

/** The pipes of a card as `[way, side]`. The ways are 0, 1, 2 and 'else' for a gate, 'out' and maybe 'miss' for a move. */
export function exits(card) {
  if (isGate(card)) return [...card.if.map((branch, i) => [i, branch.go]), ['else', card.else]]
  return card.miss
    ? [
        ['out', card.out],
        ['miss', card.miss],
      ]
    : [['out', card.out]]
}

/** How many move cards a player may lay in a round. Gates are extra. */
export const budget = round => (round === 1 ? FIRST : EACH)

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)

function checkCell(cell) {
  if (!CELLS.includes(cell)) throw new BadCard(`bad cell ${quote(cell, 10)}: use A1 to ${CELLS.at(-1)}`)
  return cell
}

function checkSide(side, what) {
  if (typeof side !== 'string' || !Object.hasOwn(SIDES, side))
    throw new BadCard(`${what} must be up, down, left or right`)
  return side
}

function checkKeys(card) {
  const known = isGate(card) ? GATE_KEYS : MOVE_KEYS
  const unknown = Object.keys(card).filter(key => !known.includes(key))
  if (!unknown.length) return
  const some = unknown
    .sort()
    .slice(0, 5)
    .map(key => quote(key))
  throw new BadCard(`unknown keys [${some.join(', ')}]; a gate has at, if and else, a move has at, move, out and miss`)
}

function cleanBranch(branch) {
  if (!isObject(branch) || Object.keys(branch).sort().join() !== 'go,test')
    throw new BadCard('a branch has test and go')
  parseCondition(branch.test)
  return { test: branch.test, go: checkSide(branch.go, 'go') }
}

function cleanGate(card) {
  const branches = card.if
  if (!Array.isArray(branches) || branches.length < 1 || branches.length > MAX_BRANCHES)
    throw new BadCard(`if must be a list of 1 to ${MAX_BRANCHES} branches like {"test": "distance <= 2", "go": "up"}`)
  return { at: card.at, if: branches.map(cleanBranch), else: checkSide(card.else, 'else') }
}

function cleanMove(card) {
  if (!CARDS.includes(card.move)) throw new BadCard(`needs a move, one of ${CARDS.join(', ')}, or an if`)
  const clean = { at: card.at, move: card.move, out: checkSide(card.out, 'out') }
  if (card.miss) clean.miss = checkSide(card.miss, 'miss')
  return clean
}

const cleanName = name => cut(asText(name || '').replace(/[^\p{L}\p{N}_ '!?.-]/gu, ''), MAX_NAME_LENGTH).trim()

function cleanCard(card, round, taken = []) {
  if (!isObject(card)) throw new BadCard('must be an object')
  checkCell(card.at)
  if (taken.includes(card.at)) throw new BadCard(`${card.at} is used twice this round`)
  checkKeys(card)
  const clean = isGate(card) ? cleanGate(card) : cleanMove(card)
  const name = cleanName(card.name)
  if (name) clean.name = name
  clean.round = round
  return clean
}

/** Runs a check for one card of a list. If it fails, the message says which one: its place in the list, and its cell. */
function forCard(card, index, check) {
  try {
    return check()
  } catch (error) {
    if (!(error instanceof BadCard)) throw error
    const at = card?.at
    throw new BadCard(`card ${index + 1}${CELLS.includes(at) ? ` (${at})` : ''}: ${error.message}`)
  }
}

/** Checks the new cards of one round. They go on empty cells or cover older cards, which never move or change. */
export function cleanCards(cards, round = 1) {
  const limit = budget(round)
  if (!Array.isArray(cards) || cards.length > limit + GATES)
    throw new BadCard(`cards must be a list of up to ${limit} moves this round, plus ${GATES} free gate`)
  const clean = []
  cards.forEach((card, i) => {
    const taken = clean.map(other => other.at)
    clean.push(forCard(card, i, () => cleanCard(card, round, taken)))
  })
  const gates = clean.filter(isGate).length
  if (gates > GATES) throw new BadCard(`at most ${GATES} gate per round`)
  if (clean.length - gates > limit) throw new BadCard(`at most ${limit} moves this round, the free gate comes on top`)
  return clean
}

const isRound = value => Number.isInteger(value) && value >= 1 && value <= ROUNDS

/**
 * Checks a whole board, oldest cards first. Cards keep their `round`; one without a valid round counts as round 1.
 * It does not check how many cards each round had, so that a search can try any board.
 */
export function cleanBoard(cards) {
  const limit = FIRST + EACH * (ROUNDS - 1) + GATES * ROUNDS
  if (!Array.isArray(cards) || cards.length > limit) throw new BadCard(`a board is a list of up to ${limit} cards`)
  return cards.map((card, i) =>
    forCard(card, i, () => {
      if (!isObject(card)) return cleanCard(card)
      const { round, ...rest } = card
      return cleanCard(rest, isRound(round) ? round : 1)
    }),
  )
}
