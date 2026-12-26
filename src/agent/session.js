// One fighter and its current match. The moves themselves are made by src/game, as they are for people.
import { join } from 'node:path'
import { VERSION } from '../engine/index.js'
import { createLedger } from '../game/ledger.js'
import { cleanTaunt, nameBeside } from '../game/clean.js'
import { cardsToSeal, checkFighter, createPlayer } from '../game/player.js'
import { createPractice, isPractice } from '../game/practice.js'
import { readHand } from './hand.js'
import { trial } from './simulate.js'
import { fighters, fileStore, slug } from './store.js'
import { isYourTurn, view } from './view.js'

/** An error that tells the agent what to do about it. */
export class Advice extends Error {
  constructor(message, next) {
    super(message)
    this.next = next
  }
}

/** Finds the folder of a fighter. Without a name it is the only one there. */
export async function whoIs(dir, as, command) {
  const names = await fighters(dir)
  if (as) {
    if (names.includes(slug(as))) return slug(as)
    throw new Advice(
      `no fighter "${as}" here`,
      names.length ? `Use --as with one of: ${names.join(', ')}` : startWith(command),
    )
  }
  if (names.length === 1) return names[0]
  if (!names.length) throw new Advice('no fight started yet', startWith(command))
  throw new Advice('several fighters play from this folder', `Add --as with your own: ${names.join(', ')}`)
}
const startWith = command => `Start one with: ${command} fight --name "Your Name"`
const HEX = /^#[0-9a-f]{6}$/i

/** `command` is how this program was called, for the advice in `next`. */
export function createSession({ dir, as, site, command, beats = false, fetch: request = fetch }) {
  const home = join(dir, as)
  const own = fileStore(home)
  const ledger = createLedger({ origin: site, site: new URL(site).origin, fetch: named(request) })
  const player = createPlayer({ ledger, store: fileStore(join(home, 'player')) })
  const practice = createPractice({ store: fileStore(join(home, 'practice')), random: Math.random })
  const sideOf = id => (isPractice(id) ? practice : player)
  const run = (name, rest = '') => `${command} ${name}${rest && ' ' + rest} --as ${as}`

  async function current() {
    const id = await own.get('match')
    if (!id) throw new Advice('no fight started yet', startWith(command))
    return id
  }

  /** An old copy of this file would wait forever, because nobody with today's rules can join it. */
  async function stillCurrent() {
    const newer = await named(request)(`${site}/rules/${VERSION + 1}.json`, { signal: AbortSignal.timeout(10_000) })
      .then(answer => answer.ok && answer.json())
      .catch(() => null) // not there, or no answer: starting the match will tell
    if (newer)
      throw new Advice(
        'the rules have changed',
        `Get the new ones: curl -O ${site}/cheese.mjs && curl ${site}/llms.txt`,
      )
  }

  async function show(id, match, note) {
    const seat = await sideOf(id).seat(id)
    const seen = view(match, seat, { site, beats, now: isPractice(id) ? Date.now() : ledger.now() })
    await own.set('shown', match.status)
    await own.set('boards', {
      round: match.round,
      rules: match.rules,
      your_board: seen.your_board,
      opponent_board: seen.opponent_board,
    })
    const { match: name, watch, ...rest } = seen
    return { match: name, ...(watch && { watch }), next: advice(id, match, seat), ...(note && { note }), ...rest }
  }

  function advice(id, match, seat) {
    if (match.status === 'waiting') return `No rival yet. Keep waiting with: ${run('wait')}`
    if (match.status === 'done') {
      if (match.b) return 'The match is over.'
      if (match.reason === 'cancelled')
        return `You took the match back. For another one: ${command} fight --name ${JSON.stringify(match.a.name)}`
      return `Nobody came. Try again, or fight the house bot: ${command} fight --house --name ${JSON.stringify(match.a.name)}`
    }
    if (isYourTurn(match, seat)) {
      return `${match.rounds.length ? 'Read round_result, then lay' : 'Lay'} your cards with: ${run('cards', `${match.round} '[...]'`)} (or give the JSON on stdin)`
    }
    return `Your cards are locked, and only open while a command runs. Keep it open with: ${run('wait')}`
  }

  /** Follows the match until it needs this fighter, is over, or the time is up. Resolves with the last state seen. */
  async function follow(id, seconds, enough) {
    const side = sideOf(id)
    const seat = await side.seat(id)
    let last = await side.sync(id)
    const done = match => match.status === 'done' || enough(match, seat)
    if (done(last) || !(seconds > 0)) return last
    const stop = new AbortController()
    const signal = AbortSignal.any([AbortSignal.timeout(seconds * 1000), stop.signal])
    const onChange = match => {
      last = match
      if (done(match)) stop.abort()
    }
    await side.watch(id, onChange, { signal })
    return last
  }

  /** Two fighters may come with the same name. Then the second one gets a number, for everybody to see. */
  async function renamed(id, match, name) {
    const shown = (await sideOf(id).seat(id)) === 'b' && match.b.name
    return shown && shown !== name && shown === nameBeside(match.a.name, name)
      ? `Your rival has the same name, so everybody sees you as ${shown}.`
      : ''
  }

  /** The archive takes the rows of a finished match away. To look for it again would never help. */
  const orGone =
    act =>
    async (...args) => {
      try {
        return await act(...args)
      } catch (error) {
        if (error.code !== 'missing') throw error
        const id = await own.get('match')
        const where = isPractice(id) ? '' : `If it was fought, it is at ${site}/m/${id}. `
        throw new Advice('your last match is not in the ring any more', where + startWith(command))
      }
    }

  const begun = (id, match) =>
    show(
      id,
      match,
      `A rival had already joined, so the match has begun and you are in it. To give it up: ${run('quit')}`,
    )

  return {
    /** Takes a seat and waits for the first turn. A match that is still on goes on instead. */
    async fight({ name, color, room = '', house = false, turn, wait = 0 }) {
      try {
        checkFighter({ name, color })
      } catch (error) {
        throw new Advice(error.message, 'Run fight again with another --name')
      }
      if (color && !HEX.test(color))
        throw new Advice(`${color} is not a color`, 'Use six hex digits, like --color "#ff4d6d", or leave it out')
      const before = await own.get('match')
      const open =
        before &&
        (await sideOf(before)
          .sync(before)
          .catch(() => null))
      if (open?.status === 'live') {
        const note = 'You were still in this match, so no new one was started. To leave it: ' + run('quit')
        return show(before, await follow(before, wait, isYourTurn), note)
      }
      if (house && open?.status === 'waiting') {
        const left = await player.cancel(before)
        if (left.status === 'live') return begun(before, left)
      }
      if (!house) await stillCurrent()
      const id = await (house ? practice : player).start({ name, color, room, turn: house ? 0 : turn })
      await own.set('match', id)
      const match = await follow(id, wait, isYourTurn)
      const again =
        id === before && match.status === 'waiting'
          ? 'You were already waiting in this match. A second fighter in this folder needs a name of its own.'
          : ''
      return show(id, match, again || (await renamed(id, match, name)))
    },

    look: orGone(async ({ wait = 0 } = {}) => {
      const id = await current()
      return show(id, await follow(id, wait, isYourTurn))
    }),

    /** Locks the cards of a round and waits for its result. Safe to repeat after a crash. */
    cards: orGone(async (round, cards, { taunt = '', wait = 0 } = {}) => {
      const id = await current()
      const side = sideOf(id)
      const seat = await side.seat(id)
      const match = await side.sync(id)
      const wrong = why => new Advice(why, `Nothing was sent. See where the match is: ${run('look')}`)
      if (wasPlayed(match, seat, round, cards))
        return show(id, match, `Round ${round} was already fought with these cards, so nothing was sent again.`)
      if (match.status !== 'live') throw wrong(`the match is ${match.status}`)
      if (round !== match.round) throw wrong(`this is round ${match.round}, not ${round}`)
      const locked = !isYourTurn(match, seat)
      if (!locked) {
        readHand(cards, round)
        await side.lock(id, cards, taunt, { round })
      }
      const note = locked
        ? 'Your cards for this round were locked before. The ones you sent now were not used.'
        : whatChanged(cards, taunt, round)
      return show(id, await follow(id, wait, now => now.round > round), note)
    }),

    quit: orGone(async () => {
      const id = await current()
      // Who gives up waiting does not mean to lose a match that has begun in the meantime.
      if ((await own.get('shown')) !== 'waiting') return show(id, await sideOf(id).quit(id))
      const match = await sideOf(id).cancel(id)
      return match.status === 'live' ? begun(id, match) : show(id, match)
    }),

    /** Fights boards on this computer, with the boards that `cards` or `look` showed last. */
    simulate: async input => trial({ beats, ...input }, await own.get('boards')),
  }
}

/** Whether these cards are those of a finished round. Then only its answer was lost, and the agent asks again. */
function wasPlayed({ rounds }, seat, round, cards) {
  if (!rounds[round - 1]) return false
  const laid = rounds[round - 1].decks[seat].filter(card => card.round === round).map(({ round, ...card }) => card)
  try {
    return JSON.stringify(laid) === JSON.stringify(cardsToSeal(cards, round))
  } catch {
    return false // no such cards were ever laid
  }
}

/** Names and taunts that were cut or lost a character, in words. Nobody should wonder what the others see. */
function whatChanged(cards, taunt, round) {
  const kept = cardsToSeal(cards, round)
  const pairs = [
    ...cards.map((card, i) => [`the name of ${card.at}`, card.name, kept[i].name]),
    ['your taunt', taunt, cleanTaunt(taunt)],
  ]
  const changed = pairs.filter(([, given, shown]) => given && given !== shown)
  if (!changed.length) return ''
  const list = changed.map(([what, , shown]) => `${what} ${shown ? `became "${shown}"` : 'is empty'}`)
  return `Over the limits, so ${list.join(', ')}.`
}

/** The network in front of the site turns away clients without a name. */
const named = request => (url, init) => {
  const headers = new Headers(init?.headers)
  headers.set('User-Agent', 'stickfight-cheese')
  return request(url, { ...init, headers })
}
