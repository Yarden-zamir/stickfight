// Plain words for moves, cells and directions. Everything a player reads in the deck builder comes from here or from
// the rules, never from the names in the JSON.
import { MOVES, SIDES, rules } from '../../engine/index.js'
import { ARROW } from '../board.js'
import { KIND, title } from '../rules.js'

export const RULES = rules()
export const DIRECTIONS = ['left', 'up', 'down', 'right']
export { ARROW, KIND, title }

/** Names that fit on a card on a phone. */
const SHORT = {
  jab: 'Jab',
  kick: 'Kick',
  jump_kick: 'Sky kick',
  uppercut: 'Upper',
  sweep: 'Sweep',
  grab: 'Slam',
  cheese_throw: 'Volley',
  fondue: 'Beam',
  block: 'Shield',
  parry: 'Counter',
  dodge: 'Vanish',
  dash: 'Dash',
  sidestep: 'Circle',
  fly: 'Fly',
  charge: 'Power',
  nibble: 'Cheese',
}
export const short = move => SHORT[move] || title(move)

/** The hand, sorted the way a newcomer looks for a card. */
export const HAND = [
  { id: 'attack', name: 'Attack', kinds: ['strike', 'ki'] },
  { id: 'guard', name: 'Guard', kinds: ['guard'] },
  { id: 'move', name: 'Move', kinds: ['move'] },
  { id: 'power', name: 'Boost', kinds: ['power'] },
].map(group => ({ ...group, moves: RULES.cards.filter(move => group.kinds.includes(KIND[move])) }))

const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`
export { count }

/** What a card is worth, in two or three words. */
export function worth(move) {
  const { dmg, uses } = MOVES[move]
  if (dmg) return `${dmg} damage`
  if (move === 'charge') return `+${RULES.power.charge} power`
  if (move === 'nibble') return `+${/heal (\d+)/.exec(MOVES.nibble.text)?.[1]} health`
  return (
    {
      block: 'stops hits',
      parry: 'hits back',
      dodge: 'steps back',
      dash: 'closes in',
      sidestep: 'slips past',
      fly: 'goes up',
    }[move] || count(uses, 'use')
  )
}

const MOVE_WORD = new RegExp(
  `\\b(${Object.keys(MOVES)
    .sort((a, b) => b.length - a.length)
    .join('|')})\\b`,
  'g',
)
/** Text of the rules or of a report, with the names that stand on the cards. */
export const named = text => String(text).replace(MOVE_WORD, move => title(move))

/** Everything about a move in one or two sentences. */
export function about(move) {
  const { dmg, range, speed, uses } = MOVES[move]
  const facts = []
  if (dmg) facts.push(`${dmg} damage`)
  if (range) facts.push(range > 11 ? 'reaches everywhere' : `reaches ${count(range, 'tile')}`)
  if (speed !== undefined) facts.push(`speed ${speed} of 5`)
  if (uses) facts.push(uses === 1 ? 'once a round' : `${uses} times a round`)
  return { facts: facts.join(', '), text: named(MOVES[move].text) }
}

/** The cell that a direction leads to, or null when it leaves the board. */
export function beside(cell, side) {
  const [dx, dy] = SIDES[side]
  const x = cell.charCodeAt(0) - 65 + dx
  const y = Number(cell[1]) - 1 + dy
  const { columns, rows } = RULES.board
  return x < 0 || x >= columns || y < 0 || y >= rows ? null : String.fromCharCode(65 + x) + (y + 1)
}

/** "A, B and C" */
export const listing = words =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
