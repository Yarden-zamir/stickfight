// Finds a match wherever it is: on this device, in the archive or in the ledger.
import { look, lookOlder, lookRecent } from './look.js'
import { isMatchId } from './protocol.js'
import { isPractice } from './practice.js'
import { createBell, follow, missing } from './watch.js'

const TIMEOUT = 15_000
const ARCHIVED = /^\w{1,40}$/

export function openSource({ ledger, player, practice, origin = '', fetch = globalThis.fetch }) {
  const bell = createBell()

  /**
   * An archived match, or null. Without a server that says which matches exist, the answer for a missing file is a 404,
   * or the page itself.
   */
  async function archived(id) {
    if (!ARCHIVED.test(id)) return null
    const answer = await fetch(`${origin}/matches/${id}.json`, { signal: AbortSignal.timeout(TIMEOUT) })
    if (answer.status === 404) return null
    if (!answer.ok) throw new Error(`the archive answered ${answer.status}`)
    if (!(answer.headers.get('Content-Type') ?? '').includes('json')) return null
    const match = await answer.json()
    return match?.match === id ? match : null // other files live there too, like the index
  }

  async function live(id) {
    if (!isMatchId(id)) throw missing(id)
    if (player) return player.sync(id)
    const match = await look(ledger, id)
    if (!match) throw missing(id)
    return match
  }

  const read = async id => (isPractice(id) ? practice.sync(id) : ((await archived(id)) ?? live(id)))

  async function watch(id, onChange, options = {}) {
    if (isPractice(id)) return practice.watch(id, onChange, options)
    const { every = 1500, signal, onError } = options
    // A lost connection must not hide an archived match behind moves that somebody posted under its id later.
    while (!signal?.aborted) {
      try {
        const old = await archived(id)
        if (!old) break
        await onChange?.(old)
        return old
      } catch (error) {
        onError?.(error)
        await bell.wait(id, every, signal)
      }
    }
    if (signal?.aborted) return null
    if (player) return player.watch(id, onChange, options)
    return follow({ ...options, id, read: live, now: ledger.now, bell, onChange })
  }

  return { read, watch, recent: () => lookRecent(ledger), older: before => lookOlder(ledger, before) }
}
