// One simulated or fought round in one line: who wins, and what did it.
import { RULES, title } from './words.js'

const other = side => (side === 'a' ? 'b' : 'a')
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
  const [best] = tally(round, result === 'win' ? me : other(me))
  const what = best ? `${result === 'win' ? 'Your' : 'Their'} ${title(best[0])} did the most, ${best[1]} damage.` : ''
  const beat = round.beats.length
  const late = beat > RULES.beats_per_round ? ' in overtime' : ` on beat ${beat}`
  const how = round.beyond
    ? `Both fall${late}, and you ${verb} because ${result === 'win' ? 'they' : 'you'} were hit harder.`
    : round.ko
      ? `You ${verb} by knockout${late}.`
      : `Nobody falls. You ${verb} ${mine} to ${theirs} on health.`
  return { result, text: `${how} ${what}`.trim() }
}
