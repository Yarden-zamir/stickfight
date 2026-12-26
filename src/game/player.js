// The one way to take part, for people and for agents. Every step can be interrupted and repeated: what a move needs
// is in the store before the move is posted, and a move that arrives twice counts once.
import { BadCard, VERSION, cleanCards, otherSeat } from '../engine/index.js'
import { isSmall } from './canon.js'
import { tidyCard } from './clean.js'
import { look } from './look.js'
import {
  TURN,
  TURNS,
  WAIT,
  cleanColor,
  cleanTaunt,
  createIdentity,
  isName,
  isTurn,
  roomDoor,
  roomId,
  roomPass,
  sealHash,
  sign,
} from './protocol.js'
import { createBell, follow, missing } from './watch.js'

const IDENTITY = 'identity'
const CURRENT = 'current'
const SETTLE = 60 // two new tabs may both make an identity. After this pause, both use the one that was saved last
const MAX_LOOKS = 30 // matches that one `start` reads at most, whatever strangers have posted
const MAX_JOINS = 8 // times that somebody else may be faster before a player waits in a match of their own
const AT_ONCE = 20 // of the newest open matches are weighed against each other. Then come older ones
const JOIN_MARGIN = 10_000 // a match that is about to expire is not worth joining
const LATE_MARGIN = 500 // the clock of the site is only estimated
const SHOW_MARGIN = 15_000 // so close to the deadline, a show could come after a `late` and reveal cards for nothing
const MAX_OWED = 3 // moves without a decision in one go: late, show, and one to spare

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
      'name must be 2 to 24 characters: letters, digits, single spaces, _ . - (it starts and ends with a letter, digit or _, and is not that of the house)',
    )
  return { name, color: cleanColor(color, name) }
}

/** Cards as they are sealed. They may carry the `round` that the engine gave them. Throws BadCard. */
export function cardsToSeal(cards, round) {
  if (!isSmall(cards)) throw new BadCard('these cards are too long or nested too deep')
  const plain = Array.isArray(cards) ? cards.map(withoutRound) : cards
  return cleanCards(plain, round).map(tidyCard).map(withoutRound)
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

  async function read(id) {
    const match = await look(ledger, id)
    if (!match) throw missing(id)
    return match
  }

  const seatIn = (match, me) => (me ? (['a', 'b'].find(seat => match?.[seat]?.key === me.key) ?? null) : null)

  async function seat(id) {
    const me = await store.get(seatKey(id))
    return me ? seatIn(await look(ledger, id), me) : null
  }

  // ---------- writing ----------

  const post = async (me, data, options) => ledger.post(await sign(me, data, ledger.site), options)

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
      const late = !match[otherSeat(seat)].ready && ledger.now() >= deadline + LATE_MARGIN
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
    const match = await look(ledger, current.match)
    if (!seatIn(match, me) || match.status === 'done') return null
    // Under other rules nobody can join it any more: the page or the script was renewed while its player waited.
    const fresh = match.rules === VERSION && match.deadline - ledger.now() > JOIN_MARGIN
    if (match.status === 'live' || (current.room === room && fresh)) return current.match
    return (await takeBack(match.match, me)) ? null : match.match
  }

  /** Closes an own open match. False if somebody has joined it before: then it is on. */
  async function takeBack(id, me) {
    await post(me, { match: id, kind: 'close', seat: 'a' })
    return (await look(ledger, id))?.status !== 'live'
  }

  /**
   * A match in the room that waits for a rival and has not been tried yet: the oldest of the newest ones, so that two
   * players choose the same. If those are all over, older ones follow. `tried` is also the budget.
   */
  async function findOpen(roomName, tried) {
    const room = roomId(roomName)
    const wanted = ({ match, rules, door }) => rules === VERSION && (!room || door === roomDoor(match, roomName))
    const newest = (await ledger.opens(room, wanted)).map(row => row.data.match)
    while (newest.length) {
      for (const id of newest.splice(0, AT_ONCE).reverse()) {
        if (tried.has(id)) continue
        if (tried.size >= MAX_LOOKS) return null
        const match = await look(ledger, id)
        if (match?.status === 'waiting' && match.deadline - ledger.now() > JOIN_MARGIN) return match
        tried.add(id)
      }
    }
    return null
  }

  /**
   * Two players who arrive together both find nobody and both open a match. The site gives every row its own place in
   * time, so each looks again after opening: the older open stays, the younger player takes theirs back and joins.
   */
  async function pairUp(fighter, roomName, turn) {
    const room = roomId(roomName)
    const me = await identity()
    const tried = new Set()
    let mine = null
    let joins = 0
    for (;;) {
      const target = joins < MAX_JOINS ? await findOpen(roomName, tried) : null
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
        joins++
        if (await join(target.match, me, fighter, roomName)) return target.match
        continue
      }
      mine = hex(16)
      const door = room && { door: roomDoor(mine, roomName) }
      const at = ledger.now()
      await remember(mine, me, room)
      await post(
        me,
        { match: mine, kind: 'open', at, ...fighter, key: me.key, rules: VERSION, turn, room, ...door },
        { until: at + WAIT },
      )
    }
  }

  async function join(id, me, fighter, roomName) {
    const room = roomId(roomName)
    await remember(id, me, room)
    await post(me, { match: id, kind: 'join', ...fighter, key: me.key, ...(room && { pass: roomPass(id, roomName) }) })
    if (seatIn(await look(ledger, id), me)) return true
    await store.delete(seatKey(id))
    return false
  }

  /** `turn` is the time for the cards of a round, in seconds. It counts if nobody waits already. */
  async function start({ name, color, room, turn = TURN / 1000 } = {}) {
    const fighter = checkFighter({ name, color })
    if (!isTurn(turn)) throw new Error(`turn must be ${TURNS.join(' to ')} seconds`)
    return inOrder('start', async () => (await resume(roomId(room))) ?? (await pairUp(fighter, room, turn)))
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
    // The answer to these cards was lost, and by now the round is over. Then there is nothing left to do.
    if (match.rounds[expected - 1] && wasLaid(match, seat, expected, cardsToSeal(cards, expected))) return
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
    const until = deadline - SHOW_MARGIN
    const rivalIsBound = match.seals[otherSeat(seat)] !== null
    const shown = rivalIsBound && ledger.now() < until && (await postInTime(me, { ...move, kind: 'show' }, until))
    if (!shown) await post(me, { match: id, kind: 'seal', seat, round, hash })

    const after = await read(id)
    const fought = after.rounds[round - 1]
    if (fought && !wasLaid(after, seat, round, hand.cards)) throw new Error('this round was fought without these cards')
    if (fought || after.status !== 'live') return
    if (!after.seals[seat]) throw new Error('too late, this round goes on without your cards')
    if (after.seals[seat] !== hash) await checkSame(id, round, after.seals[seat], hand)
  }

  /** Whether this round was fought with exactly these new cards. */
  function wasLaid({ rounds }, seat, round, cards) {
    const laid = rounds[round - 1]?.decks[seat].filter(card => card.round === round).map(withoutRound)
    return JSON.stringify(laid) === JSON.stringify(cards)
  }

  /** False if the site did not take the move before that time, for example because it asked to wait. */
  async function postInTime(me, move, until) {
    try {
      return Boolean(await post(me, move, { until }))
    } catch (error) {
      if (error.code === 'late') return false
      throw error
    }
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

  /** Leaves a match. `close` cannot hurt when somebody has just joined, so it is all that a waiting match ever gets. */
  const leave = (id, { onlyWaiting }) =>
    act(id, async () => {
      const me = await store.get(seatKey(id))
      const match = await read(id)
      const seat = seatIn(match, me)
      if (!seat) throw new Error('you do not fight in this match')
      if (match.status === 'waiting') await post(me, { match: id, kind: 'close', seat })
      if (match.status === 'live' && !onlyWaiting) await post(me, { match: id, kind: 'quit', seat })
    })

  return {
    start,
    seat,
    sync,
    lock: (id, cards, taunt = '', { round } = {}) => act(id, () => commit(id, cards, taunt, round)),
    cancel: id => leave(id, { onlyWaiting: true }),
    quit: id => leave(id, { onlyWaiting: false }),
    watch: (id, onChange, options) => follow({ ...options, id, read: sync, now: ledger.now, bell, onChange }),
  }
}
