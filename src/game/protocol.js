// A match is a list of signed moves. This file turns the list into the state of the match. docs/protocol.md has the
// table of every state and move. Everything in a row was written by a stranger.
import { KO_BONUS, ROUNDS, WEDGES, cleanCards, movesOf, otherSeat, runRound } from '../engine/index.js'
import { canon, isSmall } from './canon.js'
import { cleanColor, cleanName, cleanTaunt, nameBeside, tidyCard } from './clean.js'
import { sha256 } from './sha256.js'
import { isKey, signatureCheck } from './signing.js'

export { cleanColor, cleanName, cleanTaunt, isName } from './clean.js'
export { sha256 } from './sha256.js'
export { canon } from './canon.js'
export { createIdentity, sign } from './signing.js'

export const TURN = 180_000 // to seal cards, unless the `open` says otherwise
export const TURNS = [60, 900] // seconds that an `open` may give, from and to. After that a match is stale anyway
export const OLD_TURN = 300_000 // in matches whose `open` says nothing
const OWN_TURN = 6 // the first rules under which an `open` could say it. Before, nobody looked
export const REVEAL = 300_000 // to show them. Long enough for a phone that fell asleep
export const WAIT = 300_000 // an open match waits this long for a rival
export const STALE = 900_000 // a live match without a move is over
const MAX_MISSED = 2 // passes in a row that lose the match
const SEATS = ['a', 'b']
const SEAT_MOVES = ['seal', 'show', 'late', 'quit', 'close'] // all that the key of a seat may sign after `open` and `join`

export const isMatchId = value => typeof value === 'string' && /^[0-9a-f]{16}$/.test(value)
const isHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The public id of a room. The name itself never leaves the device. */
export function roomId(name) {
  const room = plainRoom(name)
  return room && sha256(room).slice(0, 16)
}

const plainRoom = name =>
  String(name ?? '')
    .trim()
    .toLowerCase()

/** What opens the door of a match in a room. Only somebody who knows the name of the room can make it. */
export const roomPass = (match, name) => sha256(canon({ match, room: plainRoom(name) }))

/** The lock of that door, for the `open`. It is public, differs for every match and does not reveal the pass. */
export const roomDoor = (match, name) => sha256(roomPass(match, name))

/** What a seal hides. The seat is part of it, so a copied seal cannot be opened by the copier. */
export const sealHash = ({ match, seat, round, cards, taunt, salt }) =>
  sha256(canon({ match, seat, round, cards, taunt, salt }))

// ---------- who sits where ----------

/** Usable rows, oldest first. Nothing after this has to fear deep or huge data. */
function ordered(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .filter(row => isObject(row) && Number.isFinite(row.createdAt) && isObject(row.data) && isSmall(row.data))
    .sort((x, y) => x.createdAt - y.createdAt)
}

/** The `open` says when it was made. Without that, somebody could post it again after its rows were deleted. */
export const isOpen = ({ data, createdAt }) =>
  data.kind === 'open' &&
  Number.isFinite(data.at) &&
  Math.abs(createdAt - data.at) <= WAIT &&
  isMatchId(data.match) &&
  isKey(data.key) &&
  Number.isSafeInteger(data.rules) &&
  (data.room === '' || (isMatchId(data.room) && isHash(data.door)))

const isJoin = ({ data, createdAt }, open) =>
  data.kind === 'join' &&
  isKey(data.key) &&
  data.key !== open.data.key &&
  createdAt < open.createdAt + WAIT &&
  (open.data.room === '' || (isHash(data.pass) && sha256(data.pass) === open.data.door))

/**
 * The rows that were signed by the seats they speak for, for this `site` (its origin). The first valid `open` decides which match this is and who has
 * seat a, the first valid `join` who has seat b. The result holds one `open`, at most one `join`, and otherwise only
 * moves that a seat may sign: so nobody can bring a second `join` past this check, and `replay` seats the same two keys.
 */
export async function verify(rows, site) {
  if (!site) throw new TypeError('verify needs the site that the rows come from')
  const sorted = ordered(rows)
  const signedByItself = async row => (await signatureCheck(row.data.key, site))(row.data)
  const open = await findFirst(sorted, async row => isOpen(row) && (await signedByItself(row)))
  if (!open) return []
  const later = sorted.slice(sorted.indexOf(open) + 1).filter(row => row.data.match === open.data.match)
  const join = await findFirst(later, async row => isJoin(row, open) && (await signedByItself(row)))
  const checks = {
    a: await signatureCheck(open.data.key, site),
    b: join && (await signatureCheck(join.data.key, site)),
  }
  const isSeated = ({ data }, i) => data.seat === 'a' || (data.seat === 'b' && join && i > later.indexOf(join))
  const signed = await Promise.all(
    later.map(
      (row, i) =>
        row === join || (SEAT_MOVES.includes(row.data.kind) && isSeated(row, i) && checks[row.data.seat](row.data)),
    ),
  )
  return [open, ...later.filter((_, i) => signed[i])]
}

async function findFirst(list, test) {
  for (const item of list) if (await test(item)) return item
}

// ---------- replay ----------

/** The state of a match after these verified rows, or null if nobody opened it. Never throws because of a row. */
export function replay(rows, { now } = {}) {
  const sorted = ordered(rows)
  const open = sorted.find(isOpen)
  if (!open) return null
  const state = begin(open)
  for (const row of sorted.slice(sorted.indexOf(open) + 1)) {
    if (row.data.match !== state.match) continue
    expire(state, row.createdAt)
    if (state.status === 'done') break
    const { kind } = row.data
    if (typeof kind === 'string' && Object.hasOwn(MOVES, kind)) MOVES[kind](state, row, open)
  }
  if (Number.isFinite(now)) expire(state, now)
  return view(state)
}

const newSeat = ({ name, color, key }) => ({
  name: cleanName(name),
  color: cleanColor(color, key),
  key,
  cheese: 0,
  dealt: 0,
  board: [],
  missed: 0,
  ...NOT_PLAYED,
})
const NOT_PLAYED = { seal: null, passed: false, shown: null }

function begin({ data, createdAt }) {
  const state = {
    match: data.match,
    rules: data.rules,
    private: data.room !== '',
    created: createdAt,
    status: 'waiting',
    phase: null,
    since: createdAt,
    last: createdAt,
    turn: data.rules >= OWN_TURN ? turnTime(data.turn) : OLD_TURN,
    round: 1,
    pot: 0,
    a: newSeat(data),
    b: null,
    rounds: [],
    winner: null,
    reason: null,
    ended: null,
  }
  if (!movesOf(data.rules)) finish(state, createdAt, null, 'the rules changed during this match')
  return state
}

export const isTurn = seconds => Number.isInteger(seconds) && seconds >= TURNS[0] && seconds <= TURNS[1]

/** Milliseconds per turn. The one who opens a match decides for both. */
const turnTime = seconds => (isTurn(seconds) ? seconds * 1000 : OLD_TURN)

function finish(state, at, winner, reason) {
  Object.assign(state, { status: 'done', phase: null, ended: at, winner, reason })
}

function enter(state, phase, at) {
  Object.assign(state, { phase, since: at })
}

const didPart = ({ phase }, player) => player.passed || (phase === 'seal' ? player.seal : player.shown) !== null

const BY_TIME = ['nobody came', 'opponent left the ring', 'both fighters left the ring']

/** Whether a match is over only because nobody moved. A reader with a wrong clock can be wrong about that. */
export const endedByTime = ({ status, reason }) => status === 'done' && BY_TIME.includes(reason)

/** Ends a match that was left alone until this time. */
function expire(state, time) {
  if (state.status === 'waiting' && time >= state.created + WAIT)
    finish(state, state.created + WAIT, null, 'nobody came')
  if (state.status !== 'live' || time < state.last + STALE) return
  const faithful = SEATS.filter(seat => didPart(state, state[seat]))
  if (faithful.length === 1) finish(state, state.last + STALE, faithful[0], 'opponent left the ring')
  else finish(state, state.last + STALE, null, 'both fighters left the ring')
}

/** What each kind of move does. A move that does not fit the state changes nothing. */
const MOVES = {
  join(state, row, open) {
    if (state.status !== 'waiting' || !isJoin(row, open)) return
    state.b = { ...newSeat(row.data), name: nameBeside(state.a.name, row.data.name) }
    state.status = 'live'
    state.last = row.createdAt
    enter(state, 'seal', row.createdAt)
  },

  seal(state, { data, createdAt }) {
    const player = turnOf(state, data, 'seal')
    if (!player || !isHash(data.hash)) return
    player.seal = data.hash
    state.last = createdAt
    if (state[otherSeat(data.seat)].seal) enter(state, 'show', createdAt)
  },

  show(state, { data, createdAt }) {
    const player = turnOf(state, data, state.phase)
    const hash = player && hashOf(data)
    if (!hash) return
    if (state.phase === 'seal' && state[otherSeat(data.seat)].seal) {
      // The rival can change nothing any more, so this seat needs no seal of its own: it seals and shows in one move.
      player.seal = hash
      enter(state, 'show', createdAt)
    }
    if (state.phase !== 'show' || player.seal !== hash) return
    player.shown = { cards: legalCards(data.cards, state.round), taunt: cleanTaunt(data.taunt) }
    state.last = createdAt
    if (didPart(state, state[otherSeat(data.seat)])) fight(state, createdAt)
  },

  late(state, { data, createdAt }) {
    if (state.status !== 'live' || data.round !== state.round || !SEATS.includes(data.seat)) return
    const rival = state[otherSeat(data.seat)]
    if (!didPart(state, state[data.seat]) || didPart(state, rival) || createdAt < deadline(state)) return
    state.last = createdAt
    if (state.phase === 'show') return finish(state, createdAt, data.seat, 'opponent did not show the sealed cards')
    rival.passed = true
    rival.missed++
    if (rival.missed >= MAX_MISSED) return finish(state, createdAt, data.seat, 'opponent missed two rounds in a row')
    enter(state, 'show', createdAt)
  },

  quit(state, { data, createdAt }) {
    if (state.status === 'waiting') return MOVES.close(state, { data, createdAt })
    if (SEATS.includes(data.seat)) finish(state, createdAt, otherSeat(data.seat), 'forfeit')
  },

  close(state, { data, createdAt }) {
    if (state.status === 'waiting' && data.seat === 'a') finish(state, createdAt, null, 'cancelled')
  },
}

/** The player of this move, if the match waits for exactly this from them. */
function turnOf(state, { seat, round }, phase) {
  if (state.status !== 'live' || state.phase !== phase || round !== state.round || !SEATS.includes(seat)) return null
  return didPart(state, state[seat]) ? null : state[seat]
}

function hashOf(data) {
  try {
    return sealHash(data)
  } catch {
    return null // nested too deep to be cards
  }
}

function legalCards(cards, round) {
  try {
    return cleanCards(cards, round).map(tidyCard)
  } catch {
    return []
  }
}

/** Both sides have played: lay the cards, fight, hand out cheese. */
function fight(state, at) {
  const { a, b, round } = state
  for (const player of [a, b]) {
    player.board = [...player.board, ...(player.shown?.cards ?? [])]
    if (!player.passed) player.missed = 0
  }
  const result = runRound(a.board, b.board, round, { explain: true, version: state.rules })
  const prize = WEDGES[round - 1] + state.pot
  const bonus = result.winner && result.ko ? KO_BONUS : 0
  if (result.winner) state[result.winner].cheese += prize + bonus
  state.pot = result.winner ? 0 : prize
  a.dealt += result.dealt[0]
  b.dealt += result.dealt[1]
  state.rounds.push({
    ...result,
    prize,
    bonus,
    taunts: { a: a.shown?.taunt ?? '', b: b.shown?.taunt ?? '' },
    decks: { a: a.board, b: b.board },
    cheese: { a: a.cheese, b: b.cheese },
  })
  if (round === ROUNDS) return finish(state, at, ...verdict(a, b))
  Object.assign(a, NOT_PLAYED)
  Object.assign(b, NOT_PLAYED)
  state.round++
  enter(state, 'seal', at)
}

function verdict(a, b) {
  if (a.cheese !== b.cheese) return [a.cheese > b.cheese ? 'a' : 'b', 'more cheese']
  if (a.dealt !== b.dealt) return [a.dealt > b.dealt ? 'a' : 'b', 'cheese tied, more damage dealt']
  return [null, 'perfect tie, the cheese is shared']
}

function deadline({ status, phase, since, created, turn }) {
  if (status === 'waiting') return created + WAIT
  if (status === 'live') return since + (phase === 'seal' ? turn : REVEAL)
  return null
}

function view(state) {
  const { a, b } = state
  const seat = player =>
    player && {
      name: player.name,
      color: player.color,
      cheese: player.cheese,
      dealt: player.dealt,
      ready: state.status === 'live' && didPart(state, player),
      missed: player.missed, // turns in a row, up to the last round
      key: player.key,
    }
  const { match, status, round, pot, phase, since, created, ended, rules, rounds, winner, reason, turn } = state
  return {
    match,
    status,
    round,
    pot,
    phase,
    since,
    deadline: deadline(state),
    turn,
    created,
    ended,
    private: state.private,
    rules,
    a: seat(a),
    b: seat(b),
    boards: { a: a.board, b: b?.board ?? [] },
    seals: { a: a.seal, b: b?.seal ?? null },
    rounds,
    winner,
    reason,
  }
}
