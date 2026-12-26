// The fights that the lobby shows, without the page: what the ledger said so far, and which own fight still runs.
import { isPractice } from '../game/practice.js'

const REREAD = 10 // running fights to look at again in one go. The others have their turn the next time

const isOver = match => match.status === 'done'

/** `source` is where matches come from, see src/game/source.js. */
export function createFightList(source) {
  const known = new Map() // by id. A fight stays when newer ones push it out of the latest
  let before = Number.MAX_SAFE_INTEGER // where the older ones begin, a time of the site
  let end = false // nothing older is left in the ledger

  const put = match => {
    known.delete(match.match) // to the end of the line, so that everybody has a turn to be read again
    known.set(match.match, match)
  }
  const oldest = matches => Math.min(...matches.map(match => match.created))

  return {
    get all() {
      return [...known.values()]
    },
    get end() {
      return end
    },
    /** Asks for the latest fights, and for those that were still running. Resolves with the latest, or null without an answer. */
    async refresh() {
      const recent = await source.recent().catch(() => null)
      if (!recent) return null
      // Nothing in common with what is known: there may be fights in between, so the older ones begin here again.
      if (recent.length && !recent.some(match => known.has(match.match))) {
        before = oldest(recent)
        end = false
      }
      const listed = new Set(recent.map(match => match.match))
      const running = [...known.values()].filter(match => !isOver(match) && !listed.has(match.match)).slice(0, REREAD)
      const again = await Promise.all(running.map(match => source.read(match.match).catch(() => match)))
      for (const match of [...again, ...recent]) put(match)
      return recent
    },
    /** One page more. Without an answer nothing changes. */
    async older() {
      const page = await source.older(before).catch(() => null)
      if (!page) return
      end = !page.length
      if (end) return
      before = Math.min(before, oldest(page))
      for (const match of page) if (!known.has(match.match)) known.set(match.match, match)
    },
  }
}

/**
 * The newest fight of this browser that is not over, null if there is none, or undefined if nobody answers. `own` are
 * the ids, newest first, and `recent` the latest fights or null. A rival can fill a match with rubbish until it is
 * missing there, so a missing one is asked for by its id. `onOver` hears which ones need no question any more.
 */
export async function findRunning({ own, recent, practice, source, onOver }) {
  let unanswered = false
  for (const id of own) {
    try {
      const match = isPractice(id)
        ? await practice.sync(id)
        : (recent?.find(match => match.match === id) ?? (await source.read(id)))
      if (!isOver(match)) return { ...match, match: id }
      onOver(id)
    } catch (error) {
      if (error.code !== 'missing') unanswered = true
    }
  }
  return unanswered ? undefined : null
}
