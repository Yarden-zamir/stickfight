// Fights on this computer, as many as an agent likes. The engine is the one that decides the match.
import { BadCard, cleanCards, simulate } from '../engine/index.js'

const isMany = list => Array.isArray(list) && list.length > 0 && list.every(Array.isArray)

/**
 * `cards` and `opponent_cards` are laid on the boards of the match. `my_board` and `opponent_board` replace those boards.
 * Each may be one list, or a list of lists: then every one of mine fights every one of theirs.
 */
export function trial(input, match) {
  const known = ['cards', 'opponent_cards', 'my_board', 'opponent_board', 'round']
  const wrong = Object.keys(input).filter(key => !known.includes(key))
  if (wrong.length) throw new BadCard(`unknown keys ${wrong.join(', ')}; simulate takes ${known.join(', ')}`)
  const round = input.round ?? match?.round ?? 1
  const mine = boards('my_board', input.my_board ?? match?.your_board ?? [], input.cards ?? [], round)
  const theirs = boards(
    'opponent_board',
    input.opponent_board ?? match?.opponent_board ?? [],
    input.opponent_cards ?? [],
    round,
  )

  if (!mine.many && !theirs.many) return { round, ...simulate(mine.list[0], theirs.list[0], round) }
  const fights = mine.list.map(x => theirs.list.map(y => brief(simulate(x, y, round))))
  return { round, won: fights.map(row => row.filter(f => f.result === 'won').length), of: theirs.list.length, fights }
}

function boards(name, base, hands, round) {
  if (isMany(base) && isMany(hands)) throw new BadCard(`give many cards or many ${name}s, not both`)
  const lay = (board, hand) => [...board, ...cleanCards(hand, round)]
  if (isMany(base)) return { many: true, list: base.map(board => lay(board, hands)) }
  if (isMany(hands)) return { many: true, list: hands.map((hand, i) => numbered(i, () => lay(base, hand))) }
  if (!Array.isArray(base)) throw new BadCard(`${name} must be a list of cards`)
  return { many: false, list: [lay(base, hands)] }
}

function numbered(i, lay) {
  try {
    return lay()
  } catch (error) {
    if (error instanceof BadCard) throw new BadCard(`cards ${i}, ${error.message}`)
    throw error
  }
}

const brief = ({ result, ko, your_hp, opponent_hp }) => ({ result, ko, your_hp, opponent_hp })
