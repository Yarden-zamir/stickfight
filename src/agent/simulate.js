// Fights on this computer, as many as an agent likes. The engine is the one that decides the match.
import { BadCard, simulate } from '../engine/index.js'
import { knockedOut } from '../game/report.js'
import { beatLine } from './beats.js'
import { readHand } from './hand.js'

const KNOWN = ['cards', 'opponent_cards', 'my_board', 'opponent_board', 'round', 'beats']

/**
 * `cards` and `opponent_cards` are laid on the boards of the match. `my_board` and `opponent_board` replace those boards.
 * Several hands, as an object with a name for each or as a list of lists, all fight each other.
 */
export function trial(input, match) {
  const wrong = Object.keys(input).filter(key => !KNOWN.includes(key))
  if (wrong.length) throw new BadCard(`unknown keys ${wrong.join(', ')}; simulate takes ${KNOWN.join(', ')}`)
  const round = input.round ?? match?.round ?? 1
  const ideas = lay('my_board', input.my_board ?? match?.your_board ?? [], input.cards ?? [], 'idea', round)
  const replies = lay(
    'opponent_board',
    input.opponent_board ?? match?.opponent_board ?? [],
    input.opponent_cards ?? [],
    'reply',
    round,
  )
  const fight = (mine, theirs) => simulate(mine, theirs, round, { version: match?.rules })
  if (ideas.many || replies.many) return { round, ...compare(ideas.boards, replies.boards, fight) }
  const { beats, ko, ...result } = fight(ideas.boards[0][1], replies.boards[0][1])
  return {
    round,
    ...result,
    margin: margin(result),
    knocked_out: fallen(result),
    beats: input.beats ? beats : beats.map(beatLine),
  }
}

/** The boards of one side, as `[name, board]`. */
function lay(what, board, hands, noun, round) {
  if (!Array.isArray(board)) throw new BadCard(`${what} must be a list of cards`)
  const isList = Array.isArray(hands)
  if (isList && (!hands.length || !hands.every(Array.isArray)))
    return { many: false, boards: [['', [...board, ...readHand(hands, round)]]] }
  const named = isList ? hands.map((hand, i) => [`${noun} ${i + 1}`, hand]) : Object.entries(hands)
  if (!named.length) throw new BadCard(`give at least one ${noun}, like {"plan A": [cards]}`)
  return { many: true, boards: named.map(([name, hand]) => [name, [...board, ...cleaned(name, hand, round)]]) }
}

function cleaned(name, hand, round) {
  try {
    return readHand(hand, round)
  } catch (error) {
    if (error instanceof BadCard) throw new BadCard(`${name}: ${error.message}`)
    throw error
  }
}

/** After a double knockout, how much less this side fell below zero. That decides the round. */
const margin = ({ your_hp, opponent_hp, below_zero: below }) =>
  below ? below.opponent - below.you : your_hp - opponent_hp
const fallen = ({ your_hp, opponent_hp }) => knockedOut(your_hp, opponent_hp)
const cell = fight =>
  `${fight.result} ${margin(fight) > 0 ? '+' : ''}${margin(fight)}${{ both: ' double KO', you: ' KO', opponent: ' KO' }[fallen(fight)] ?? ''}`

/** Every idea against every reply, the safest idea first: most wins, then the best of the worst margins. */
function compare(ideas, replies, fight) {
  const rows = ideas.map(([name, mine]) => {
    const fights = replies.map(([reply, theirs]) => ({ reply, ...fight(mine, theirs) }))
    const wins = fights.filter(fight => fight.result === 'won').length
    const worst = fights.reduce((least, fight) => (margin(fight) < margin(least) ? fight : least))
    return { name, fights, wins, worst }
  })
  rows.sort((x, y) => y.wins - x.wins || margin(y.worst) - margin(x.worst))
  const line = ({ name, fights, wins }) => ({
    idea: name || 'your cards',
    wins: `${wins} of ${fights.length}`,
    ...Object.fromEntries(fights.map(fight => [`vs ${fight.reply || 'their board'}`, cell(fight)])),
  })
  return { best: rows[0].name || 'your cards', ideas: rows.map(line) }
}
