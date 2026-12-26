// A match on this device only, against the house or between two players who pass the device around. It is a match like any other: the same moves, the same replay. Only
// the signatures and the clock are missing, because there is nobody to convince and nobody to wait for.
import { VERSION, carryOn, devise, otherSeat, runRound } from '../engine/index.js'
import { canon } from './canon.js'
import { HOUSE, cleanTaunt } from './clean.js'
import { cardsToSeal, checkFighter } from './player.js'
import { replay, sealHash } from './protocol.js'
import { createBell, follow, missing } from './watch.js'

export { HOUSE }

const PREFIX = 'local-'
const GAMES = 'practice' // the ids of the kept matches, newest first
const KEPT = 100
const HOUSE_COLOR = '#ffd23f'
const WIN = 100 // HP that a won round is worth to it
/** Hands that the house thinks through in a round. It takes it easy while it is ahead, so that a beginner can win too. */
const TRIES = { ahead: 1, even: 6, behind: 60 }
const GUESSES = 2 // boards that it expects from the player, besides the one it sees
// Against a player who goes round and round and wins with it. It then knows better what comes next.
const LESSONS = 2 // rounds that it loses before it sees through that
const LOOP_TRIES = { ahead: 3, even: 80, behind: 80 }
const LOOP_GUESSES = 5
const MEMORY = 10 // matches that it remembers
// Not real keys: nothing is signed here.
const YOU = 'BA' + 'A'.repeat(85)
const RAT = 'BB' + 'A'.repeat(85)

/** Who chooses now when two players share the device. Whoever locked last starts the next round. */
export function turnOf(match) {
  const first = match.round % 2 ? 'a' : 'b'
  return match[first].ready ? otherSeat(first) : first
}

export const isPractice = id => String(id).startsWith(PREFIX)

/**
 * The house sees only what a player can see: the boards and the fights before. What the player adds now, it guesses.
 * `known` are the hands that came next when the player won another match with these same cards.
 */
function houseCards(match, known, random) {
  const { a, b, boards, round, rules: version } = match
  const state = b.cheese > a.cheese ? 'ahead' : b.cheese < a.cheese ? 'behind' : 'even'
  const loop = seenThrough(match)
  const expect = loop ? () => carryOn(boards.a, loop, round, random) : () => devise(boards.a, round, random)
  const tries = known.length ? TRIES.behind : (loop ? LOOP_TRIES : TRIES)[state]
  const guesses = known.length ? known : [[], ...Array.from({ length: loop ? LOOP_GUESSES : GUESSES }, expect)]
  const judge = cards =>
    guesses.reduce((lead, guess) => {
      const { hp, winner } = runRound([...boards.b, ...cards], [...boards.a, ...guess], round, { version })
      return lead + hp[0] - hp[1] + (winner === 'a' ? WIN : winner ? -WIN : 0)
    }, 0)
  const hands = Array.from({ length: tries }, () => devise(boards.b, round, random))
  return hands
    .map(cards => ({ cards, score: judge(cards) }))
    .reduce((best, next) => (next.score > best.score ? next : best)).cards
}

/** The loop of a player who keeps winning although the spark goes round the same way in every fight. Otherwise null. */
function seenThrough({ rounds }) {
  if (rounds.filter(({ winner }) => winner === 'a').length < LESSONS) return null
  const loops = rounds.map(loopOf)
  return loops.every(Boolean) ? loops.at(-1) : null
}

/** The moves that the spark of the player passed in a fight, if it left each of its cards the same way every time. */
function loopOf({ beats, decks }) {
  const loop = new Map()
  let again = 0
  for (const { card, exit } of beats.flatMap(({ a }) => a.path)) {
    if (card === null || exit === null) continue // START, or the spark stays here for this beat
    const { at, move, ...pipes } = decks.a[card]
    const out = pipes[exit] ?? pipes.if[exit].go
    if (!loop.has(at)) loop.set(at, { at, move, out })
    else if (loop.get(at).out === out) again++
    else return null
  }
  const moves = [...loop.values()].filter(({ move }) => move)
  return again >= 2 && moves.length >= 2 ? moves : null
}

const handsOf = ({ rows }) =>
  rows.filter(({ data }) => data.kind === 'show' && data.seat === 'a').map(({ data }) => data.cards)

/** The order in which cards were laid says nothing. */
const sameCards = (...hands) => new Set(hands.map(cards => canon(cards.map(card => canon(card)).sort()))).size === 1

export function createPractice({ store, random = Math.random }) {
  const bell = createBell()
  const randomHex = length => Array.from({ length }, () => Math.floor(random() * 16).toString(16)).join('')

  async function load(id) {
    const game = await store.get(id)
    if (!game) throw missing(id)
    return game
  }

  /** Adds moves in one step, so a closed page never leaves half a round behind. */
  function add(game, ...moves) {
    const from = (game.rows.at(-1)?.createdAt ?? Date.now()) + 1
    const rows = moves.map((data, i) => ({
      id: `${from + i}`,
      createdAt: from + i,
      data: { match: game.match, ...data },
    }))
    return { ...game, rows: [...game.rows, ...rows] }
  }

  function show(id, game) {
    const match = replay(game.rows)
    if (!match) throw missing(id) // saved by an older version of the page
    // Nobody waits here, so the time runs only while somebody looks at the page. The builder keeps it.
    const here = { ...match, match: id, deadline: null, turn: game.timed ? match.turn : null }
    if (game.couch) return { ...here, couch: true }
    return { ...here, house: true, b: { ...match.b, name: HOUSE, color: HOUSE_COLOR } }
  }

  async function forget(ids) {
    for (const id of ids) await store.delete(id)
  }

  /** With a `rival`, `{ name, color }`, two people play. Without one it is the house. `turn` is in seconds, 0 for no limit. */
  async function start({ name, color, rival, turn = 0 } = {}) {
    const fighter = checkFighter({ name, color })
    const other = rival ? checkFighter(rival) : { name: 'The house', color: HOUSE_COLOR }
    const match = randomHex(16)
    const id = PREFIX + match
    const game = add(
      { match, couch: !!rival, timed: turn > 0, rows: [] },
      { kind: 'open', at: Date.now(), ...fighter, key: YOU, rules: VERSION, turn, room: '' },
      { kind: 'join', ...other, key: RAT },
    )
    await store.set(id, game)
    const games = [id, ...((await store.get(GAMES)) ?? [])]
    await store.set(GAMES, games.slice(0, KEPT))
    await forget(games.slice(KEPT))
    return id
  }

  /** What the player laid next after the same hands, in the last matches that they won against the house. */
  async function remembered(game) {
    const now = handsOf(game)
    if (!now.length) return []
    const ids = ((await store.get(GAMES)) ?? []).slice(0, MEMORY)
    const games = await Promise.all(ids.map(id => store.get(id)))
    return games.map(old => lessonOf(old, now)).filter(Boolean)
  }

  /** The hand that came after `now` in an old match that the player won, or null. A broken save teaches nothing. */
  function lessonOf(old, now) {
    try {
      if (!old || old.couch) return null
      const hands = handsOf(old)
      const same = hands.length > now.length && now.every((hand, i) => sameCards(hand, hands[i]))
      return same && replay(old.rows)?.winner === 'a' ? hands[now.length] : null
    } catch {
      return null
    }
  }

  const sync = async id => show(id, await load(id))

  async function lock(id, cards, taunt = '', { round: expected, seat } = {}) {
    const game = await load(id)
    const match = show(id, game)
    const { round } = match
    if (match.status !== 'live') throw new Error(`the match is ${match.status}`)
    if (expected !== undefined && expected !== round)
      throw new Error(`these cards are for round ${expected}, now is round ${round}`)
    const yours = { cards: cardsToSeal(cards, round), taunt: cleanTaunt(taunt) }
    if (game.couch) return lockCouch(id, game, match, yours, seat)
    const theirs = { cards: cardsToSeal(houseCards(match, await remembered(game), random), round), taunt: '' }
    return save(
      id,
      add(game, seal(game, 'b', round, theirs), turnOver('a', round, yours), turnOver('b', round, theirs)),
    )
  }

  const turnOver = (seat, round, hand) => ({ kind: 'show', seat, round, ...hand, salt: '' })
  const seal = (game, seat, round, hand) => {
    const hash = sealHash({ match: game.match, ...turnOver(seat, round, hand) })
    return { kind: 'seal', seat, round, hash }
  }
  /** The first hand waits aside, sealed. With the second one both turn over. */
  function lockCouch(id, game, match, hand, seat) {
    const turn = turnOf(match)
    if (seat && seat !== turn) throw new Error(`it is the turn of ${match[turn].name}`)
    const { round } = match
    if (!match[otherSeat(turn)].ready) return save(id, { ...add(game, seal(game, turn, round, hand)), waiting: hand })
    const { waiting, ...rest } = game
    // Whoever has not sealed shows first, because the other one can no longer change anything.
    return save(id, add(rest, turnOver(turn, round, hand), turnOver(otherSeat(turn), round, waiting)))
  }

  async function quit(id) {
    const game = await load(id)
    return save(id, add(game, { kind: 'quit', seat: game.couch ? turnOf(show(id, game)) : 'a' }))
  }

  async function save(id, game) {
    await store.set(id, game)
    bell.ring(id)
    return show(id, game)
  }

  /** The games of this device, newest first. */
  async function games() {
    const ids = (await store.get(GAMES)) ?? []
    const all = await Promise.all(ids.map(id => sync(id).catch(() => null)))
    return all.filter(Boolean)
  }

  return {
    start,
    sync,
    games,
    lock,
    quit,
    cancel: sync, // nobody ever waits here
    async seat(id) {
      const game = await store.get(id)
      return game ? (game.couch ? turnOf(show(id, game)) : 'a') : null
    },
    watch: (id, onChange, options) => follow({ ...options, id, read: sync, now: Date.now, bell, onChange }),
  }
}
