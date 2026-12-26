// The time for one turn. Online the match has a deadline. On this device nobody else waits, so the time only runs while
// the player looks at the page, and goes on where it was.
const SPARE = 6000 // before the time of an online turn is over, the cards have to be on their way
const AWAY = 2000 // a longer pause between two ticks means that nobody looked at the page
const KEEP = 5000

/** `now` is the clock of the match, and `memory` keeps the time for a closed tab. */
export function createClock({ memory, now }) {
  let own = null // on this device only: `{ key, turn, left, runs, saved }`
  let ticked = Date.now()

  return {
    /** A new turn begins, or one that was left before goes on. */
    wind(match, me) {
      const key = `clock:${match.match}`
      const turn = `${match.round}${me}`
      const saved = memory.read(key)
      const left = saved?.turn === turn ? saved.left : match.turn
      // Two players at one device: it starts when the next one says that they have it.
      own = match.deadline || !match.turn ? null : { key, turn, left, runs: !match.couch, saved: left }
    },
    /** To be called all the time. `looking` says whether the player can choose cards and sees them. */
    tick(looking) {
      const time = Date.now()
      const passed = time - ticked
      ticked = time
      if (!own?.runs || !looking || passed > AWAY) return
      own.left -= passed
      if (own.saved - own.left < KEEP) return
      own.saved = own.left
      memory.write(own.key, { turn: own.turn, left: own.left })
    },
    /** Milliseconds to choose cards, or null without a limit. */
    left(match, choosing) {
      if (own) return own.left
      if (!match.deadline || match.status === 'done') return null
      return match.deadline - now() - (choosing ? SPARE : 0)
    },
    /** The player at this device has it now, so their time runs. */
    begin() {
      if (own) own.runs = true
    },
    get waits() {
      return own?.runs === false
    },
    drop: match => memory.drop(`clock:${match.match}`),
  }
}
