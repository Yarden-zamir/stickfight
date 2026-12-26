// Reading matches out of the ledger.
import { replay, verify } from './protocol.js'

/**
 * A match as it is now, or null. The time is taken before the rows are read. Otherwise a move that lands in between
 * would be missing while the clock already says that nobody made one, for example on a device that slept meanwhile.
 */
export async function look(ledger, id) {
  const asked = Date.now()
  const rows = await ledger.match(id)
  return replay(await verify(rows, ledger.site), { now: ledger.earliest(Math.min(asked, Date.now())) })
}

const RECENT_PAGES = 3 // every open lobby asks for them again and again

/** The latest matches for a list, newest first. */
export const lookRecent = ledger => lookAll(ledger, () => ledger.recent(), RECENT_PAGES)
/** Those that began before a time of the site. Empty only if there are none. */
export const lookOlder = (ledger, before) => lookAll(ledger, () => ledger.older(before))

/** A page may hold nothing but rubbish. Then the next ones follow, until somebody has fought or the ledger ends. */
async function lookAll(ledger, ask, most = Infinity) {
  const found = []
  for (let pages = 1; ; pages++) {
    const asked = Date.now()
    const lists = await ask()
    const now = ledger.earliest(Math.min(asked, Date.now()))
    const matches = await Promise.all(lists.map(async ({ rows }) => replay(await verify(rows, ledger.site), { now })))
    // Nobody knows an id before its `open`. A match with older rows was made to confuse the order of the pages.
    found.push(...matches.filter((match, i) => match?.created === lists[i].rows[0].createdAt))
    if (!lists.length || pages === most || found.some(match => match.b)) return found
    const before = lists.at(-1).rows[0].createdAt
    ask = () => ledger.older(before)
  }
}
