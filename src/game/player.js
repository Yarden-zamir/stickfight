// The one way to take part, for people and for agents. Every step can be interrupted and repeated: what a move needs
// is in the store before the move is posted, and a move that arrives twice counts once.
import { BadCard, VERSION, cleanCards } from '../engine/index.js'
import { isSmall } from './canon.js'
import { cleanTaunt, createIdentity, isName, cleanColor, replay, roomId, sealHash, sign, verify } from './protocol.js'
import { createBell, follow, missing } from './watch.js'

const IDENTITY = 'identity'
const CURRENT = 'current'
const SETTLE = 60 // two new tabs may both make an identity. After this pause, both use the one that was saved last
const JOIN_MARGIN = 10_000 // a match that is about to expire is not worth joining
const LATE_MARGIN = 500 // the clock of the site is only estimated
const SHOW_MARGIN = 15_000 // so close to the deadline, a show could come after a `late` and reveal cards for nothing
const MAX_OWED = 3 // moves without a decision in one go: late, show, and one to spare
const other = seat => (seat === 'a' ? 'b' : 'a')

const seatKey = id => `seat:${id}`
const sealKey = (id, round, hash) => `seal:${id}:${round}:${hash}` // never overwritten, so two tabs cannot lose cards

const hex = length =>
  Array.from(crypto.getRandomValues(new Uint8Array(length / 2)), byte => byte.toString(16).padStart(2, '0')).join('')

/** Runs the tasks of one name one after another. */
function createQueue() {
  const last = new Map()
  return (name, task) => {
    const run = (last.get(name) ?? Promise.resolve()).then(task)
    const settled = run.catch(() => {}).finally(() => last.get(name) === settled && last.delete(name))
    last.set(name, settled)
    return run
  }
}

/** The name and the look of a fighter, or an Error for the player. */
export function checkFighter({ name, color }) {
  if (!isName(name))
    throw new Error(
      'name must be 2 to 24 characters: letters, digits, space, _ . - (it starts and ends with a letter, digit or _)',
    )
  return { name, color: cleanColor(color, name) }
}

/** Cards as they are sealed. They may carry the `round` that the engine gave them. Throws BadCard. */
export function cardsToSeal(cards, round) {
  if (!isSmall(cards)) throw new BadCard('these cards are too long or nested too deep')
  const plain = Array.isArray(cards) ? cards.map(withoutRound) : cards
  return cleanCards(plain, round).map(withoutRound)
}

function withoutRound(card) {
  if (typeof card !== 'object' || card === null || Array.isArray(card)) return card
  const { round, ...rest } = card
  return rest
}

export function createPlayer({ ledger, store }) {
  const inOrder = createQueue()
  const bell = createBell()
  const syncing = new Map()

  // ---------- reading ----------

  const look = async id => replay(await verify(await ledger.match(id)), { now: ledger.now() })

  async function read(id) {
    const match = await look(id)
    if (!match) throw missing(id)
    return match
  }

  const seatIn = (match, me) => (me ? (['a', 'b'].find(seat => match?.[seat]?.key === me.key) ?? null) : null)

  async function seat(id) {
    const me = await store.get(seatKey(id))
    return me ? seatIn(await look(id), me) : null
  }

  // ---------- writing ----------

  const post = async (me, data) => ledger.post(await sign(me, data))

  async function identity() {
    if (!(await store.get(IDENTITY))) {
      await store.set(IDENTITY, await createIdentity())
      await new Promise(resolve => setTimeout(resolve, SETTLE))
    }
    return store.get(IDENTITY)
  }

  /** Saved before the first move of a match, so that a player who disappears in between finds the way back. */
  async function remember(id, me, room) {
    await store.set(seatKey(id), me)
    await store.set(CURRENT, { match: id, room })
  }

  /** The next move that needs no decision, or null. */
  async function owed(match, me) {
    const seat = seatIn(match, me)
    if (!seat || match.status !== 'live') return null
    const { match: id, round, phase, deadline } = match
    if (match[seat].ready) {
      const late = !match[other(seat)].ready && ledger.now() >= deadline + LATE_MARGIN
      return late ? { match: id, kind: 'late', seat, round } : null
    }
    const sealed = phase === 'show' && (await store.get(sealKey(id, round, match.seals[seat])))
    return sealed ? { match: id, kind: 'show', seat, round, ...sealed } : null
  }

  async function settle(id) {
    const me = await store.get(seatKey(id))
    let match = await read(id)
    for (let i = 0; i < MAX_OWED; i++) {
      const move = await owed(match, me)
      if (!move) break
      await post(me, move)
      match = await read(id)
    }
    return match
  }

  function sync(id) {
    if (!syncing.has(id))
      syncing.set(
        id,
        inOrder(id, () => settle(id)).finally(() => syncing.delete(id)),
      )
    return syncing.get(id)
  }

  // ---------- finding a rival ----------

  /** The match that this player is still in, as long as it fits the wish. */
  async function resume(room) {
    const current = await store.get(CURRENT)
    if (!current) return null
    const me = await store.get(seatKey(current.match))
    const match = await look(current.match)
    if (!seatIn(match, me) || match.status === 'done') return null
    const fresh = match.deadline - ledger.now() > JOIN_MARGIN
    if (match.status === 'live' || (current.room === room && fresh)) return current.match
    return (await takeBack(match.match, me)) ? null : match.match
  }

  /** Closes an own open match. False if somebody has joined it before: then it is on. */
  async function takeBack(id, me) {
    await post(me, { match: id, kind: 'close', seat: 'a' })
    return (await look(id))?.status !== 'live'
  }

  /** The oldest match in the room that waits for a rival and has not been tried yet. */
  async function findOpen(room, tried) {
    for (const { data } of await ledger.opens(room)) {
      if (tried.has(data.match) || data.rules !== VERSION) continue
      const match = await look(data.match)
      if (match?.status === 'waiting' && match.deadline - ledger.now() > JOIN_MARGIN) return match
      tried.add(data.match)
    }
    return null
  }

  /**
   * Two players who arrive together both find nobody and both open a match. The site gives every row its own place in
   * time, so each looks again after opening: the older open stays, the younger player takes theirs back and joins.
   */
  async function pairUp(fighter, room) {
    const me = await identity()
    const tried = new Set()
    let mine = null
    for (;;) {
      const target = await findOpen(room, tried)
      if (mine) {
        if (!target || target.match === mine) return mine
        if (!(await takeBack(mine, me))) return mine
        tried.add(mine)
        mine = null
      }
      if (target?.a.key === me.key) {
        await remember(target.match, me, room) // opened in another tab
        return target.match
      }
      if (target) {
        tried.add(target.match)
        if (await join(target.match, me, fighter, room)) return target.match
        continue
      }
      mine = hex(16)
      await remember(mine, me, room)
      await post(me, { match: mine, kind: 'open', ...fighter, key: me.key, rules: VERSION, room })
    }
  }

  async function join(id, me, fighter, room) {
    await remember(id, me, room)
    await post(me, { match: id, kind: 'join', ...fighter, key: me.key })
    if (seatIn(await look(id), me)) return true
    await store.delete(seatKey(id))
    return false
  }

  async function start({ name, color, room } = {}) {
    const fighter = checkFighter({ name, color })
    const place = roomId(room)
    return inOrder('start', async () => (await resume(place)) ?? (await pairUp(fighter, place)))
  }

  // ---------- playing ----------

  /**
   * Commits to cards. Whoever is first seals them. If the seal of the rival is already in the ledger, they are shown at
   * once: then there is nothing left to come back for.
   */
  async function commit(id, cards, taunt, expected) {
    const me = await store.get(seatKey(id))
    const match = await read(id)
    const seat = seatIn(match, me)
    if (!seat) throw new Error('you do not fight in this match')
    if (match.status !== 'live') throw new Error(`the match is ${match.status}`)
    const { round, phase, deadline } = match
    if (expected !== undefined && expected !== round)
      throw new Error(`these cards are for round ${expected}, now is round ${round}`)
    const hand = { cards: cardsToSeal(cards, round), taunt: cleanTaunt(taunt) }
    if (match.seals[seat]) return checkSame(id, round, match.seals[seat], hand)
    if (phase !== 'seal') throw new Error('too late, this round goes on without your cards')

    const salt = hex(32)
    const move = { match: id, seat, round, ...hand, salt }
    const hash = sealHash(move)
    await store.set(sealKey(id, round, hash), { ...hand, salt })
    const rivalIsBound = match.seals[other(seat)] !== null && ledger.now() < deadline - SHOW_MARGIN
    await post(me, rivalIsBound ? { ...move, kind: 'show' } : { match: id, kind: 'seal', seat, round, hash })

    const after = await read(id)
    const fought = after.rounds[round - 1]
    if (fought) {
      const laid = fought.decks[seat].filter(card => card.round === round).map(withoutRound)
      if (JSON.stringify(laid) !== JSON.stringify(hand.cards))
        throw new Error('this round was fought without these cards')
    }
    if (fought || after.status !== 'live') return
    if (!after.seals[seat]) throw new Error('too late, this round goes on without your cards')
    if (after.seals[seat] !== hash) await checkSame(id, round, after.seals[seat], hand)
  }

  /** The first cards count. It is fine if it holds the same cards: then an answer was lost, or another tab was faster. */
  async function checkSame(id, round, hash, { cards, taunt }) {
    const first = await store.get(sealKey(id, round, hash))
    if (JSON.stringify([first?.cards, first?.taunt]) !== JSON.stringify([cards, taunt]))
      throw new Error('your cards for this round are already locked')
  }

  /** A move with a decision, then whatever is owed after it. */
  async function act(id, move) {
    try {
      return await inOrder(id, async () => {
        await move()
        return settle(id)
      })
    } finally {
      bell.ring(id)
    }
  }

  return {
    start,
    seat,
    sync,
    lock: (id, cards, taunt = '', { round } = {}) => act(id, () => commit(id, cards, taunt, round)),
    quit: id =>
      act(id, async () => {
        const me = await store.get(seatKey(id))
        const match = await read(id)
        const seat = seatIn(match, me)
        if (!seat) throw new Error('you do not fight in this match')
        if (match.status !== 'done') await post(me, { match: id, kind: 'quit', seat })
      }),
    watch: (id, onChange, options) => follow({ ...options, id, read: sync, now: ledger.now, bell, onChange }),
  }
}
