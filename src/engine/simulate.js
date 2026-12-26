import { ROUNDS } from './constants.js'
import { cleanBoard } from './board.js'
import { BadCard } from './errors.js'
import { runRound } from './fight.js'

/**
 * Fights any two boards, seen from the side of `mine`. The beats name cells instead of card numbers. `version` is that of
 * the rules of the match, by default today's.
 */
export function simulate(mine, theirs, round = 1, { version } = {}) {
  const you = cleanBoard(mine)
  const opponent = cleanBoard(theirs)
  if (!Number.isInteger(round) || round < 1 || round > ROUNDS) throw new BadCard(`round must be 1 to ${ROUNDS}`)
  const { winner, ko, hp, beyond, beats } = runRound(you, opponent, round, { version })
  return {
    result: winner === null ? 'draw' : winner === 'a' ? 'won' : 'lost',
    ko,
    your_hp: hp[0],
    opponent_hp: hp[1],
    ...(beyond && { below_zero: { you: beyond[0], opponent: beyond[1] } }), // after a double knockout
    beats: beats.map(beat => {
      const { a, b, ...when } = withCells(beat, you, opponent)
      return { ...when, you: a, opponent: b }
    }),
  }
}

/** A beat for people and agents: it names the cells of the cards instead of their numbers on the two boards. */
export const withCells = (beat, boardA, boardB) => ({ ...beat, a: byCell(boardA, beat.a), b: byCell(boardB, beat.b) })

function byCell(cards, { card, path = [], could, ...event }) {
  return { ...event, at_cell: card === null ? null : cards[card].at, path: path.map(stop => stopByCell(cards, stop)) }
}

function stopByCell(cards, { card, exit, ...details }) {
  if (card === null) return { at: 'START' }
  const stop = { at: cards[card].at, ...details }
  if (exit !== null) stop.exit = exit
  return stop
}
