// One simulated or fought round in one line: who wins, and what did it.
import { isOvertime, otherSeat, runRound } from '../../engine/index.js'
import { RULES, title } from './words.js'

const isMove = event => event.move && event.move !== 'stunned'

/** Damage of one side by move, the greatest first. */
export function tally(round, side) {
  const sums = new Map()
  for (const beat of round.beats) {
    const { move, dmg } = beat[side]
    if (dmg) sums.set(move, (sums.get(move) || 0) + dmg)
  }
  return [...sums].sort((a, b) => b[1] - a[1])
}

/** The first moves of one side, as a rival would see them. */
export const opening = (round, side, n = 5) =>
  round.beats
    .map(beat => beat[side])
    .filter(isMove)
    .slice(0, n)
    .map(event => event.move)

/** `{ result: 'win' | 'lose' | 'draw', text }`, seen by the fighter on `me`. A `fought` round is over, a try is not. */
export function verdict(round, me, fought = false) {
  const [mine, theirs] = me === 'a' ? round.hp : [...round.hp].reverse()
  const result = round.winner === null ? 'draw' : round.winner === me ? 'win' : 'lose'
  if (result === 'draw')
    return { result, text: `A draw: ${mine} to ${theirs} health. The wedges wait for the next round.` }
  const verb = fought ? { win: 'won', lose: 'lost' }[result] : result
  const [best] = tally(round, result === 'win' ? me : otherSeat(me))
  const what = best ? `${result === 'win' ? 'Your' : 'Their'} ${title(best[0])} did the most, ${best[1]} damage.` : ''
  const beat = round.beats.length
  const late = isOvertime(beat) ? ' in overtime' : ` on beat ${beat}`
  const how = round.beyond
    ? `Both ${fought ? 'fell' : 'fall'}${late}, and you ${verb} because ${result === 'win' ? 'they' : 'you'} were hit harder.`
    : round.ko
      ? `You ${verb} by knockout${late}.`
      : `Nobody ${fought ? 'fell' : 'falls'}. You ${verb} ${mine} to ${theirs} on health.`
  return { result, text: `${how} ${what}`.trim() }
}

/** The round between `mine` and the cards of the rival as last seen, or a rival who is steered as a `puppet`. Sides stay as they are in the match. */
export function simulated(match, me, mine, puppet) {
  const decks = { ...match.boards, [me]: mine }
  const round = runRound(decks.a, decks.b, match.round, { explain: true, version: match.rules, puppet })
  return {
    ...round,
    decks,
    prize: RULES.wedges_by_round[match.round - 1] + match.pot,
    bonus: round.ko ? RULES.ko_bonus : 0,
    taunts: { a: '', b: '' },
    cheese: { a: match.a.cheese, b: match.b?.cheese ?? 0 },
  }
}
