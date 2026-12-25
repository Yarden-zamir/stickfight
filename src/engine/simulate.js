import { ROUNDS } from './constants.js'
import { cleanBoard } from './board.js'
import { BadCard } from './errors.js'
import { runRound } from './fight.js'

/** Fights any two boards, seen from the side of `mine`. The beats name cells instead of card numbers. */
export function simulate(mine, theirs, round = 1) {
  const you = cleanBoard(mine)
  const opponent = cleanBoard(theirs)
  if (!Number.isInteger(round) || round < 1 || round > ROUNDS) throw new BadCard(`round must be 1 to ${ROUNDS}`)
  const { winner, ko, hp, beats } = runRound(you, opponent, round)
  return {
    result: winner === null ? 'draw' : winner === 'a' ? 'won' : 'lost',
    ko,
    your_hp: hp[0],
    opponent_hp: hp[1],
    beats: beats.map(({ a, b, ...when }) => ({ ...when, you: byCell(you, a), opponent: byCell(opponent, b) })),
  }
}

function byCell(cards, { card, path, ...event }) {
  return { ...event, at_cell: card === null ? null : cards[card].at, path: path.map(stop => stopByCell(cards, stop)) }
}

function stopByCell(cards, { card, exit, ...details }) {
  if (card === null) return { at: 'START' }
  const stop = { at: cards[card].at, ...details }
  if (exit !== null) stop.exit = exit
  return stop
}
