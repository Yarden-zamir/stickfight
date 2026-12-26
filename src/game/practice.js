// A match on this device only, against the house or between two players who pass the device around. It is a match like any other: the same moves, the same replay. Only
// the signatures and the clock are missing, because there is nobody to convince and nobody to wait for.
import { VERSION, improvise, otherSeat, runRound } from '../engine/index.js'
import { HOUSE, cleanTaunt } from './clean.js'
import { cardsToSeal, checkFighter } from './player.js'
import { replay, sealHash } from './protocol.js'
import { createBell, follow, missing } from './watch.js'

export { HOUSE }

const PREFIX = 'local-'
const GAMES = 'practice' // the ids of the kept matches, newest first
const KEPT = 100
const SAME_FIGHT = 3 // since these rules every fight goes the same way, so games from then still play
const HOUSE_COLOR = '#ffd23f'
const TRIES = 15 // boards that the house tries every round
const WHIM = 40 // HP that its judgement is off by, so that it can be beaten
// Not real keys: nothing is signed here.
const YOU = 'BA' + 'A'.repeat(85)
const RAT = 'BB' + 'A'.repeat(85)

const OPENINGS = [
  [
    { at: 'A2', if: [{ test: 'distance > 3', go: 'up' }], else: 'right' },
    { at: 'A1', move: 'jump_kick', out: 'right', miss: 'down' },
    { at: 'B2', move: 'jab', out: 'right', miss: 'up' },
    { at: 'B1', move: 'uppercut', out: 'down' },
    { at: 'C2', move: 'sweep', out: 'left' },
  ],
  [
    { at: 'A2', move: 'fly', out: 'right' },
    { at: 'B2', if: [{ test: 'my_air == true', go: 'up' }], else: 'down' },
    { at: 'B1', move: 'kick', out: 'left', miss: 'down' },
    { at: 'B3', move: 'parry', out: 'left' },
    { at: 'A3', move: 'jab', out: 'up' },
  ],
  [
    { at: 'A2', move: 'sidestep', out: 'right' },
    {
      at: 'B2',
      if: [
        { test: 'lane_gap == 1 and distance <= 4', go: 'right' },
        { test: 'visits == 0', go: 'up' },
      ],
      else: 'down',
    },
    { at: 'C2', move: 'kick', out: 'down', miss: 'up' },
    { at: 'B3', move: 'sweep', out: 'left', miss: 'right' },
    { at: 'B1', move: 'jump_kick', out: 'right' },
  ],
]

/** Who chooses now when two players share the device. Whoever locked last starts the next round. */
export function turnOf(match) {
  const first = match.round % 2 ? 'a' : 'b'
  return match[first].ready ? otherSeat(first) : first
}

export const isPractice = id => String(id).startsWith(PREFIX)

/** The house sees only what a player can see: the boards of the rounds before. */
function houseCards({ boards, round }, style, random) {
  if (round === 1) return OPENINGS[style]
  const tries = Array.from({ length: TRIES }, () => {
    const cards = improvise(boards.b, round, random)
    const { hp } = runRound([...boards.b, ...cards], boards.a, round)
    return { cards, score: hp[0] - hp[1] + random() * WHIM }
  })
  return tries.reduce((best, next) => (next.score > best.score ? next : best)).cards
}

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
    const [open, ...rest] = game.rows
    const today = open.data.rules >= SAME_FIGHT ? { ...open, data: { ...open.data, rules: VERSION } } : open
    const match = replay([today, ...rest])
    if (!match) throw missing(id) // saved by an older version of the page
    if (game.couch) return { ...match, match: id, couch: true, deadline: null }
    return { ...match, match: id, house: true, deadline: null, b: { ...match.b, name: HOUSE, color: HOUSE_COLOR } }
  }

  async function forget(ids) {
    for (const id of ids) await store.delete(id)
  }

  /** With a `rival`, `{ name, color }`, two people play. Without one it is the house. */
  async function start({ name, color, rival } = {}) {
    const fighter = checkFighter({ name, color })
    const other = rival ? checkFighter(rival) : { name: 'The house', color: HOUSE_COLOR }
    const match = randomHex(16)
    const id = PREFIX + match
    const game = add(
      { match, couch: !!rival, style: Math.floor(random() * OPENINGS.length), rows: [] },
      { kind: 'open', at: Date.now(), ...fighter, key: YOU, rules: VERSION, room: '' },
      { kind: 'join', ...other, key: RAT },
    )
    await store.set(id, game)
    const games = [id, ...((await store.get(GAMES)) ?? [])]
    await store.set(GAMES, games.slice(0, KEPT))
    await forget(games.slice(KEPT))
    return id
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
    const theirs = { cards: cardsToSeal(houseCards(match, game.style, random), round), taunt: '' }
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
