// Reading matches out of the ledger.
import { replay, verify } from './protocol.js'

/**
 * A match as it is now, or null. The time is taken before the rows are read. Otherwise a move that lands in between
 * would be missing while the clock already says that nobody made one, for example on a device that slept meanwhile.
 */
export async function look(ledger, id) {
  const asked = Date.now()
  const rows = await ledger.match(id)
  return replay(await verify(rows, ledger.site), { now: ledger.earliest(asked) })
}

/** The latest matches for a list, newest first. */
export async function lookRecent(ledger) {
  const asked = Date.now()
  const lists = await ledger.recent()
  const now = ledger.earliest(asked)
  const matches = await Promise.all(lists.map(async ({ rows }) => replay(await verify(rows, ledger.site), { now })))
  return matches.filter(Boolean)
}
