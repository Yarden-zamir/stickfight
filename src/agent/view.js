// A match as one seat sees it, short enough to read every round.
import { EACH, FIRST, GATES, otherSeat, withCells } from '../engine/index.js'
import { isPractice } from '../game/practice.js'
import { knockedOut, report } from '../game/report.js'
import { beatLine, exitName, isPassedGate } from './beats.js'
import { lessons } from './lessons.js'
import { stakes } from './stakes.js'

const PRIZES = { won: 'THE BIG CHEESE', lost: 'a crumb', shared: 'half a cheese each' }

/** True when this seat has to lay cards now. */
export const isYourTurn = (match, seat) => match.status === 'live' && match.phase === 'seal' && !match[seat].ready

/** The cards that count: a new card on a cell covers the older one. */
export const onTop = cards => [...new Map(cards.map(card => [card.at, card])).values()]

/** With `beats`, the last round comes with everything about every beat, otherwise with a line for each. */
export function view(match, seat, { site, now, beats = false }) {
  const top = {
    match: match.match,
    ...(!isPractice(match.match) && { watch: `${site}/m/${match.match}` }),
    status: match.status,
    round: match.round,
  }
  if (!match.b) return { ...top, your_turn: false, ...(match.status === 'done' && { reason: match.reason }) }

  const me = match[seat]
  const rival = match[otherSeat(seat)]
  const yourTurn = isYourTurn(match, seat)
  return {
    ...top,
    your_turn: yourTurn,
    ...(match.status === 'done' ? outcome(match, seat) : open(match, seat, now)),
    you: { name: me.name, cheese: me.cheese, damage: me.dealt },
    opponent: { name: rival.name, cheese: rival.cheese, damage: rival.dealt, ready: rival.ready },
    your_board: onTop(match.boards[seat]),
    opponent_board: onTop(match.boards[otherSeat(seat)]),
    history: match.rounds.map(round => line(round, seat)),
    // While the cards of a round are locked, the round before is old news, and easily taken for the new one.
    ...(match.rounds.length && (yourTurn || match.status === 'done') && lastRound(match, seat, beats)),
  }
}

function lastRound(match, seat, beats) {
  const last = match.rounds.at(-1)
  const fought = beatsOf(last, seat)
  return {
    round_result: lesson(report(match, seat), fought, misses(match, seat)),
    opponent_taunt: last.taunts[otherSeat(seat)] || '(said nothing)',
    last_round: beats ? fought : fought.map(beatLine),
  }
}

/** The report that everybody gets, without what `opponent_board` says, and with the reasons behind the numbers. */
function lesson({ opponent_added, ...result }, beats, misses) {
  const cards = list => list.map(card => (card.gate ? { ...card, exits: named(card.exits) } : card))
  // `lessons` tells more about every gate, also about one that leads to the scrap on purpose.
  const scraps = beats.filter(({ you }) => you.move === 'scrap')
  const told = [
    'These gates always chose the same exit',
    ...(scraps.every(({ you }) => you.path.some(isPassedGate)) ? ['No playable move on the route'] : []),
  ]
  const notes = result.notes.filter(note => !told.some(start => note.startsWith(start)))
  return {
    ...result,
    your_cards: cards(result.your_cards),
    opponent_cards: cards(result.opponent_cards),
    notes: [...misses, ...notes, ...lessons(beats)],
  }
}
/** `missed` counts the turns in a row that a player let pass. */
const misses = (match, seat) => [
  ...(match[seat].missed
    ? ['Your time ran out, so none of your cards were added. A second miss in a row loses the match.']
    : []),
  ...(match[otherSeat(seat)].missed ? ['Your opponent missed the turn and added nothing.'] : []),
]

const named = exits => Object.fromEntries(Object.entries(exits).map(([exit, times]) => [exitName(exit), times]))

function outcome(match, seat) {
  const result = match.winner ? (match.winner === seat ? 'won' : 'lost') : 'shared'
  return { result, reason: match.reason, prize: PRIZES[result] }
}

/** The time is named after the player it runs out for. */
function open(match, seat, now) {
  const seconds = match.deadline && Math.max(0, Math.round((match.deadline - now) / 1000))
  return {
    stakes: stakes(match, seat),
    moves_allowed: match.round === 1 ? FIRST : EACH,
    free_gates: GATES,
    ...(match.deadline && { [match[seat].ready ? 'opponent_seconds_left' : 'your_seconds_left']: seconds }),
  }
}

function line(round, seat) {
  const mine = seat === 'a' ? 0 : 1
  return {
    round: round.round,
    result: round.winner ? (round.winner === seat ? 'won' : 'lost') : 'draw',
    knocked_out: knockedOut(round.hp[mine], round.hp[1 - mine]),
    your_hp: round.hp[mine],
    opponent_hp: round.hp[1 - mine],
  }
}

/** The beats of a round as this seat sees them, in the words of `simulate`. */
function beatsOf({ beats, decks }, seat) {
  return beats.map(beat => {
    const { a, b, ...when } = withCells(beat, decks.a, decks.b)
    return seat === 'a' ? { ...when, you: a, opponent: b } : { ...when, you: b, opponent: a }
  })
}
