// A match against the house, on this device only. It is a match like any other: the same moves, the same replay. Only
// the signatures and the clock are missing, because there is nobody to convince and nobody to wait for.
import { VERSION, improvise, runRound } from '../engine/index.js'
import { HOUSE, cleanTaunt } from './clean.js'
import { cardsToSeal, checkFighter } from './player.js'
import { replay, sealHash } from './protocol.js'
import { createBell, follow, missing } from './watch.js'

export { HOUSE }

const PREFIX = 'local-'
const GAMES = 'practice' // the ids of the kept matches, newest first
const KEPT = 10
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
  ],
  [
    { at: 'A2', move: 'fly', out: 'right' },
    { at: 'B2', if: [{ test: 'my_air == true', go: 'up' }], else: 'down' },
    { at: 'B1', move: 'kick', out: 'left', miss: 'down' },
    { at: 'B3', move: 'parry', out: 'left' },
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
  ],
]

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
    const match = replay(game.rows)
    if (!match) throw missing(id) // saved by an older version of the page
    return { ...match, match: id, house: true, deadline: null, b: { ...match.b, name: HOUSE, color: HOUSE_COLOR } }
  }

  async function forget(ids) {
    for (const id of ids) await store.delete(id)
  }

  async function start({ name, color } = {}) {
    const fighter = checkFighter({ name, color })
    const match = randomHex(16)
    const id = PREFIX + match
    const game = add(
      { match, style: Math.floor(random() * OPENINGS.length), rows: [] },
      { kind: 'open', at: Date.now(), ...fighter, key: YOU, rules: VERSION, room: '' },
      { kind: 'join', name: 'The house', color: HOUSE_COLOR, key: RAT },
    )
    await store.set(id, game)
    const games = [id, ...((await store.get(GAMES)) ?? [])]
    await store.set(GAMES, games.slice(0, KEPT))
    await forget(games.slice(KEPT))
    return id
  }

  const sync = async id => show(id, await load(id))

  async function lock(id, cards, taunt = '', { round: expected } = {}) {
    const game = await load(id)
    const match = show(id, game)
    const { round } = match
    if (match.status !== 'live') throw new Error(`the match is ${match.status}`)
    if (expected !== undefined && expected !== round)
      throw new Error(`these cards are for round ${expected}, now is round ${round}`)
    const yours = { cards: cardsToSeal(cards, round), taunt: cleanTaunt(taunt) }
    const theirs = { cards: cardsToSeal(houseCards(match, game.style, random), round), taunt: '' }
    const hands = { a: yours, b: theirs }
    const shows = ['a', 'b'].map(seat => ({ kind: 'show', seat, round, ...hands[seat], salt: '' }))
    const hash = sealHash({ match: game.match, ...shows[1] })
    return save(id, add(game, { kind: 'seal', seat: 'b', round, hash }, ...shows))
  }

  async function quit(id) {
    return save(id, add(await load(id), { kind: 'quit', seat: 'a' }))
  }

  async function save(id, game) {
    await store.set(id, game)
    bell.ring(id)
    return show(id, game)
  }

  return {
    start,
    sync,
    lock,
    quit,
    cancel: sync, // nobody ever waits here
    seat: async id => ((await store.get(id)) ? 'a' : null),
    watch: (id, onChange, options) => follow({ ...options, id, read: sync, now: Date.now, bell, onChange }),
  }
}
