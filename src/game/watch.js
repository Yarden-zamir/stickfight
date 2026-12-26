// Following a match: shared by the player, practice and the archive.
import { endedByTime } from './protocol.js'

const SLOWER = 1.3 // every look that finds nothing new makes the next pause longer
const LONGEST = 5 // times `every`
const HIDDEN = 20_000 // a sealed match must still be shown in time while the page is hidden
const AFTER_DEADLINE = 700

const news = m =>
  [m.status, m.round, m.phase, m.since, m.b?.key, m.a.ready, m.b?.ready, m.rounds.length, m.winner, m.reason].join()

export function missing(id) {
  return Object.assign(new Error(`there is no match ${id}`), { code: 'missing' })
}

/** Lets a `watch` look again at once, because this device has just made a move. */
export function createBell() {
  const listeners = new Set()
  return {
    ring: id => listeners.forEach(listener => listener(id)),
    /** Waits until the bell rings for this match, the time is over or the signal aborts. */
    wait: (id, ms, signal) =>
      new Promise(resolve => {
        const stop = () => {
          clearTimeout(timer)
          listeners.delete(listener)
          signal?.removeEventListener('abort', stop)
          resolve()
        }
        const listener = rung => rung === id && stop()
        const timer = setTimeout(stop, ms)
        listeners.add(listener)
        signal?.addEventListener('abort', stop)
        if (signal?.aborted) stop()
      }),
  }
}

/** Reads a match again and again until it is done or `signal` aborts. Resolves with its last state. */
export async function follow({ id, read, now, bell, onChange, every = 1500, signal, onError }) {
  let last = null
  let known = null
  let quiet = 0
  let doubted = false
  while (!signal?.aborted) {
    let match = null
    try {
      match = await read(id)
    } catch (error) {
      if (error.code === 'missing' && !last) throw error
      onError?.(error)
    }
    if (signal?.aborted) break
    quiet++
    if (match) {
      last = match
      const doubtful = endedByTime(match) && !doubted
      doubted = doubtful
      if (doubtful) {
        // Only the clock says so, and clocks are wrong at times. Nobody hears of it before a second look agrees.
        await bell.wait(id, every, signal)
        continue
      }
      if (news(match) !== known) {
        known = news(match)
        quiet = 0
        await onChange?.(match)
      }
      if (match.status === 'done') break
    }
    await bell.wait(id, untilNextLook({ match, now, every, quiet }), signal)
  }
  return last
}

function untilNextLook({ match, now, every, quiet }) {
  const pause = Math.min(every * SLOWER ** quiet, every * LONGEST)
  if (globalThis.document?.hidden) return Math.max(pause, HIDDEN)
  const left = (match?.deadline ?? 0) + AFTER_DEADLINE - now()
  return left > 0 ? Math.min(pause, left) : pause
}
