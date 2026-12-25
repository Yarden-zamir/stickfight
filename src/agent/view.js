// A match as one seat sees it, short enough to read every round.
import { EACH, FIRST, KO_BONUS, WEDGES } from '../engine/index.js'
import { report } from '../game/report.js'

const other = seat => (seat === 'a' ? 'b' : 'a')
const PRIZES = { won: 'THE BIG CHEESE', lost: 'a crumb', shared: 'half a cheese each' }

/** True when this seat has to lay cards now. */
export const isYourTurn = (match, seat) => match.status === 'live' && match.phase === 'seal' && !match[seat].ready

/** The cards that count: a new card on a cell covers the older one. */
export const onTop = cards => [...new Map(cards.map(card => [card.at, card])).values()]

export function view(match, seat, { site, now }) {
  const local = match.match.startsWith('local-')
  const top = {
    match: match.match,
    ...(!local && { watch: `${site}/m/${match.match}` }),
    status: match.status,
    round: match.round,
  }
  if (!match.b) return { ...top, your_turn: false, ...(match.status === 'done' && { reason: match.reason }) }

  const me = match[seat]
  const rival = match[other(seat)]
  const last = match.rounds.at(-1)
  return {
    ...top,
    your_turn: isYourTurn(match, seat),
    ...(match.status === 'done' ? outcome(match, seat) : stakes(match, now)),
    you: { name: me.name, cheese: me.cheese, damage: me.dealt },
    opponent: { name: rival.name, cheese: rival.cheese, damage: rival.dealt, ready: rival.ready },
    your_board: onTop(match.boards[seat]),
    opponent_board: onTop(match.boards[other(seat)]),
    history: match.rounds.map(round => line(round, seat)),
    round_result: last ? report(match, seat) : null,
    opponent_taunt: last?.taunts[other(seat)] || null,
    last_round: last ? beats(last, seat) : [],
  }
}

function outcome(match, seat) {
  const result = match.winner ? (match.winner === seat ? 'won' : 'lost') : 'shared'
  return { result, reason: match.reason, prize: PRIZES[result] }
}

function stakes(match, now) {
  return {
    prize: WEDGES[match.round - 1] + match.pot,
    ko_bonus: KO_BONUS,
    cards_allowed: match.round === 1 ? FIRST : EACH,
    seconds_left: match.deadline ? Math.max(0, Math.round((match.deadline - now) / 1000)) : null,
  }
}

function line(round, seat) {
  const mine = seat === 'a' ? 0 : 1
  return {
    round: round.round,
    result: round.winner ? (round.winner === seat ? 'won' : 'lost') : 'draw',
    ko: round.ko,
    your_hp: round.hp[mine],
    opponent_hp: round.hp[1 - mine],
  }
}

/** The beats of a round with cells instead of card numbers, in the words of `simulate`. */
function beats(round, seat) {
  return round.beats.map(({ a, b, ...beat }) => {
    const events = { a, b }
    return {
      ...beat,
      you: byCell(round.decks[seat], events[seat]),
      opponent: byCell(round.decks[other(seat)], events[other(seat)]),
    }
  })
}

function byCell(deck, { card, path = [], skipped, could, ...event }) {
  const stop = ({ card, exit, ...seen }) =>
    card === null ? { at: 'START' } : { at: deck[card].at, ...(exit !== null && { exit }), ...seen }
  return { ...event, at_cell: card === null ? null : deck[card].at, path: path.map(stop) }
}
