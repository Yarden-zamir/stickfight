// What the pages share: the way to the ledger, the player of this browser, and a memory that outlives the tab.
import { createLedger } from '../game/ledger.js'
import { createPlayer } from '../game/player.js'
import { createPractice, isPractice } from '../game/practice.js'
import { openSource } from '../game/source.js'

/** JSON in localStorage. A browser that forbids it still plays, it only forgets when the tab closes. */
function memory(prefix) {
  const spare = new Map()
  return {
    read(key) {
      try {
        const text = localStorage.getItem(prefix + key)
        if (text !== null) return JSON.parse(text)
      } catch {}
      return spare.has(key) ? structuredClone(spare.get(key)) : undefined
    },
    write(key, value) {
      spare.set(key, structuredClone(value))
      try {
        localStorage.setItem(prefix + key, JSON.stringify(value))
      } catch {}
    },
    drop(key) {
      spare.delete(key)
      try {
        localStorage.removeItem(prefix + key)
      } catch {}
    },
  }
}

const asStore = ({ read, write, drop }) => ({
  get: async key => read(key),
  set: async (key, value) => write(key, value),
  delete: async key => drop(key),
})

/** What this browser remembers of its owner: name, color, drafts, fights. */
export const mine = memory('cheese:')

const fetcher = (...args) => fetch(...args)
export const ledger = createLedger({ origin: location.origin, fetch: fetcher })
export const player = createPlayer({ ledger, store: asStore(memory('cheese:player:')) })
export const practice = createPractice({ store: asStore(memory('cheese:practice:')), random: Math.random })
export const source = openSource({ ledger, player, practice, fetch: fetcher })

export const playerOf = id => (isPractice(id) ? practice : player)

/** The fights of this browser, newest first: `{ id, room }`. */
export const fights = {
  list: () => mine.read('fights') || [],
  add(id, room = null) {
    mine.write('fights', [{ id, room }, ...this.list().filter(fight => fight.id !== id)].slice(0, 6))
  },
  room: id => fights.list().find(fight => fight.id === id)?.room ?? null,
}

const NAMES = [
  'Gouda Vibes',
  'Brie Larceny',
  'Feta Attraction',
  'Swiss Missile',
  'Curd Mentality',
  'Edam Good',
  'Colby Jack Flash',
  'Gruyere Danger',
  'Ricotta Riot',
  'Havarti Party',
]
export const COLORS = [
  ['Tomato', '#ff4d6d'],
  ['Cheddar', '#ff9f1c'],
  ['Butter', '#ffd84a'],
  ['Basil', '#7cf25a'],
  ['Mint', '#2ee6c5'],
  ['Sky', '#3ec6ff'],
  ['Plum', '#c77dff'],
  ['Ham', '#ff70d9'],
]
const any = list => list[Math.floor(Math.random() * list.length)]

/** Name and color of this visitor. Everybody starts with a good one, so nobody has to fill in a form to play. */
export function fighter() {
  const saved = mine.read('fighter')
  if (/^#[0-9a-f]{6}$/i.test(saved?.color || '') && saved.name) return saved
  const fresh = { name: any(NAMES), color: any(COLORS)[1] }
  mine.write('fighter', fresh)
  return fresh
}
export const saveFighter = change => mine.write('fighter', { ...fighter(), ...change })

const MOST = 15 // minutes. Online somebody waits, so there is always an end
/** Minutes for the cards of one round, as this visitor wants them. 0 is without a limit. */
export const turnTime = {
  choices: [1, 2, 3, 5, 10, 0],
  read() {
    const saved = mine.read('turn')
    return this.choices.includes(saved) ? saved : 3
  },
  save: minutes => mine.write('turn', minutes),
  here: () => turnTime.read() * 60,
  online: () => (turnTime.read() || MOST) * 60,
}

const LEFT = 'left' // the script of the version that `begin` has left for a new one
const ownScript = () => document.querySelector('script[src*="/main-"]')?.getAttribute('src')

/** A tab can stay open across a release. Its rules may be old then, and nobody new could join a fight it opens. */
export async function isOutdated() {
  const own = ownScript()
  if (!own) return false
  try {
    const answer = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(3000) })
    const page = answer.ok ? await answer.text() : ''
    return page.includes('src="/assets/main-') && !page.includes(own)
  } catch {
    return false
  }
}

/** True once after `begin` had to load the new version instead of starting a fight. */
export function wasUpdated() {
  const left = mine.read(LEFT)
  if (!left || left === ownScript()) return false
  mine.drop(LEFT)
  return true
}

/** Starts a fight and goes there. `room` is null for the bot, '' for a stranger, otherwise what a friend's link carries. */
export async function begin(room) {
  // Only once for each version: if the new one does not arrive, an old one is better than none.
  if (room !== null && mine.read(LEFT) !== ownScript() && (await isOutdated())) {
    mine.write(LEFT, ownScript())
    location.href = room ? roomLink(room) : '/'
    return
  }
  const { name, color } = fighter()
  const id =
    room === null
      ? await practice.start({ name, color, turn: turnTime.here() })
      : await player.start({ name, color, room, turn: turnTime.online() })
  fights.add(id, room)
  location.href = `/m/${id}`
}

/** Starts a fight of two players on this device. */
export async function beginCouch(rival) {
  mine.write('rival', rival)
  const id = await practice.start({ ...fighter(), rival, turn: turnTime.here() })
  fights.add(id)
  location.href = `/m/${id}`
}

/** The second player of this device, as last time or somebody new who looks different. */
export function secondFighter() {
  const { name, color } = fighter()
  const saved = mine.read('rival')
  const others = list => list.filter(each => each !== name && each !== color)
  return {
    name: others([saved?.name])[0] || any(others(NAMES)),
    color: others([saved?.color])[0] || any(others(COLORS.map(([, hex]) => hex))),
  }
}

/** Sixteen letters, because the check value of a room is public and a short name can be guessed from it. */
export const newRoom = () => {
  const letters = crypto.getRandomValues(new Uint8Array(16))
  return `cheese-${Array.from(letters, n => 'abcdefghjkmnpqrstuvwxyz23456789'[n % 31]).join('')}`
}
export const roomLink = room => `${location.origin}/?room=${encodeURIComponent(room)}`
