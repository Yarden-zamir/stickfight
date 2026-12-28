// The match as pictures: who won which round, how the cheese is shared, and what every round and every card brought.
// It only turns a match into HTML. The colors of the two fighters are --a and --b, like everywhere.
import { ROUNDS } from '../../engine/index.js'
import { art } from '../rulebook/art.js'
import { KIND, esc, icon } from '../rulebook/index.js'
import { tally } from './verdict.js'
import { RULES, count, short } from './words.js'

const SEATS = ['a', 'b']
const numbers = n => Array.from({ length: n }, (_, i) => i + 1)
export const dealtIn = (round, seat) => round.beats.reduce((sum, beat) => sum + beat[seat].dmg, 0)

/** What the round that is on brings, with the wedges that a draw left over. */
export const prizeOf = match => (RULES.wedges_by_round[match.round - 1] || 0) + match.pot

/** One field for each round: in the color of its winner, or with what it is worth. `nameOf` gives plain text. */
export function track(match, nameOf) {
  const said = []
  const fields = numbers(ROUNDS).map(n => {
    const round = match.rounds[n - 1]
    if (round?.winner) {
      const won = round.prize + round.bonus
      said.push(`round ${n}: ${count(won, 'wedge')} for ${nameOf(round.winner)}`)
      return `<i class="won" style="--w:var(--${round.winner})">${won}${round.bonus ? icon('ko') : ''}</i>`
    }
    if (round) {
      said.push(`round ${n}: a draw`)
      return '<i class="even">=</i>'
    }
    const now = n === match.round && match.status !== 'done'
    if (now) said.push(`round ${n}: ${count(prizeOf(match), 'wedge')} to win`)
    return `<i class="${now ? 'now' : ''}">${now ? prizeOf(match) : RULES.wedges_by_round[n - 1]}${icon('wedge')}</i>`
  })
  return `<span class="track" role="img" data-t="wedge" aria-label="${esc(said.join(', '))}"><span aria-hidden="true">${fields.join('')}</span></span>`
}

const HOLES = [
  [0.72, 0.3, 4.2],
  [0.5, -0.5, 3],
  [0.86, -0.34, 2.4],
]
const at = (angle, r) => `${(Math.cos(angle) * r).toFixed(2)} ${(Math.sin(angle) * r).toFixed(2)}`

/** The Big Cheese from above, cut into the wedges that were won. Side a has its share on the left, like in the arena. */
export function wheel(match) {
  const [a, b] = SEATS.map(seat => match[seat]?.cheese ?? 0)
  const all = a + b
  const size = (2 * Math.PI) / (all || 1)
  const from = Math.PI - (a * size) / 2
  const slices = numbers(all).map(n => {
    const seat = n <= a ? 'a' : 'b'
    const [start, middle] = [from + (n - 1) * size, from + (n - 0.5) * size]
    const shape =
      all === 1
        ? '<circle r="44"/>'
        : `<path d="M0 0L${at(start, 44)}A44 44 0 ${size > Math.PI ? 1 : 0} 1 ${at(start + size, 44)}Z"/>`
    const holes = HOLES.filter((_, i) => i < 5 - all / 6).map(([r, turn, hole]) => {
      const [x, y] = at(middle + turn * size, r * 44).split(' ')
      return `<circle class="hole" cx="${x}" cy="${y}" r="${Math.min(hole, size * 9).toFixed(1)}"/>`
    })
    const out = seat === match.winner ? at(seat === 'a' ? Math.PI : 0, 3).split(' ') : [0, 0]
    return `<g style="--w:var(--${seat});--n:${n};--x:${out[0]}px;--y:${out[1]}px">${shape}${holes.join('')}</g>`
  })
  return `<svg class="wheel" viewBox="-52 -50 104 104" aria-hidden="true"><ellipse class="rind" cy="4" rx="47" ry="47"/>${all ? slices.join('') : '<circle class="whole" r="44"/>'}</svg>`
}

/** The damage of both sides in every round, as two bars that start at the number of the round. */
export function duels(match, nameOf) {
  if (!match.rounds.length) return ''
  const most = Math.max(1, ...match.rounds.flatMap(round => SEATS.map(seat => dealtIn(round, seat))))
  const row = (round, i) => {
    const [a, b] = SEATS.map(seat => dealtIn(round, seat))
    const bar = (seat, dealt) =>
      `<i class="bar" style="--w:var(--${seat});--l:${((dealt / most) * 100).toFixed(1)}%"></i>`
    const result = round.winner
      ? `${nameOf(round.winner)} won round ${i + 1}${round.ko ? ' by knockout' : ''}`
      : `round ${i + 1} was a draw`
    return `<li aria-label="${esc(`${result}, damage ${a} to ${b}`)}"><span aria-hidden="true"><b>${a}</b>${bar('a', a)}<em class="${round.winner ? 'won' : ''}" style="--w:var(--${round.winner ?? 'a'})">${round.winner && round.ko ? icon('ko') : ''}${i + 1}</em>${bar('b', b)}<b>${b}</b></span></li>`
  }
  return `<h4>Damage by round</h4><ol class="duels">${match.rounds.map(row).join('')}</ol>`
}

/** What each kind of card dealt in one round, side by side. `who` are the headings as HTML. */
export function dealt(round, seats, who) {
  const lists = seats.map(seat => tally(round, seat).slice(0, 4))
  const most = Math.max(1, ...lists.flat().map(([, damage]) => damage))
  const bar = ([move, damage]) =>
    `<li class="k-${KIND[move]}"><span class="pic">${art(move)}</span><span class="wt">${short(move)}<i class="bar" style="--l:${((damage / most) * 100).toFixed(1)}%"></i></span><b>${damage}</b></li>`
  return `<div class="brought">${lists.map((list, i) => `<div><h4><span>${who[i]}</span><b>${dealtIn(round, seats[i])}</b></h4><ol>${list.map(bar).join('')}</ol></div>`).join('')}</div>`
}
