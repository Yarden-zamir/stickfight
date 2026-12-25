import { KO_BONUS, ROUNDS, WEDGES, otherSeat } from '../engine/index.js'

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

/** What this round pays and what it takes to win the match, in words. */
export function stakes({ round, pot, ...match }, seat) {
  const [me, rival] = [match[seat], match[otherSeat(seat)]]
  const prize = WEDGES[round - 1] + pot
  const pays = `This round pays ${plural(prize, 'wedge')}${pot ? ` (${pot} from draws)` : ''}, and ${KO_BONUS} more for a knockout.`
  const tie = `Equal wedges: total damage decides (you ${me.dealt}, opponent ${rival.dealt} so far).`
  const lead = me.cheese - rival.cheese
  if (round === ROUNDS) return `${pays} It is the last one. ${lastRound(lead, prize)} ${tie}`

  const left = prize + WEDGES.slice(round).reduce((sum, wedges) => sum + wedges, 0)
  const needs = ahead => Math.max(0, Math.floor((left - ahead) / 2) + 1)
  return `${pays} ${plural(left, 'wedge')} are left in the match. Without knockouts you need ${needs(lead)} of them to win it, the opponent ${needs(-lead)}. ${tie}`
}

/** "a win by knockout" and "a win" are any win. */
const shorter = names =>
  ['win', 'loss'].reduce(
    (list, end) =>
      list.includes(`a ${end}`) && list.includes(`a ${end} by knockout`)
        ? [`any ${end}`, ...list.filter(name => !name.includes(end))]
        : list,
    names,
  )

function lastRound(lead, prize) {
  const ends = [
    ['a win by knockout', prize + KO_BONUS],
    ['a win', prize],
    ['a draw', 0],
    ['a loss', -prize],
    ['a loss by knockout', -prize - KO_BONUS],
  ]
  const having = test => ends.filter(([, change]) => test(lead + change)).map(([name]) => name)
  const say = (names, what) =>
    names.length
      ? [`${what} ${names.length === ends.length ? 'whatever happens' : `with ${shorter(names).join(' or ')}`}.`]
      : []
  return [
    ...say(
      having(sum => sum > 0),
      'You win the match',
    ),
    ...say(
      having(sum => sum === 0),
      'The wedges are equal',
    ),
    ...say(
      having(sum => sum < 0),
      'You lose it',
    ),
  ].join(' ')
}
