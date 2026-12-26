import { $, message } from './lib/dom.js'

const REST = 1100 // milliseconds between the last beat and the first one
const NOBODY_YET = { name: 'Your rival', color: '#8fa3b8' }

/**
 * Plays a round that was only simulated, for a player who builds a board.
 * The match, its log and the lines of the crowd stay as they are, and stop() goes back to where the match was.
 */
export function createPreview({ stageEl, show, fighters, follow, seeking, controls }) {
  let kept = null
  let tell = () => {}
  let told = ''
  let rested = 0
  const label = stageEl.appendChild(createLabel())

  /**
   * Plays only the fight, without the show around it, from `beat` on (counted from 1), again and again. With `once`
   * it plays that one beat and holds. `onBeat(beat, holds)` tells where it is.
   */
  function start(round, { beat = 1, once = false, onBeat = () => {} } = {}) {
    if (!show.match) return
    kept ??= {
      match: show.match,
      phase: show.phase,
      roundIndex: show.roundIndex,
      beatIndex: show.beatIndex,
      t: show.t,
      watched: show.watched,
      finished: show.finished,
      paused: show.paused,
      turnByTurn: show.turnByTurn,
    }
    const index = round.round - 1
    const { match } = kept
    if (!match.b) follow.introduce({ ...match, b: NOBODY_YET })
    show.preview = true
    show.match = { ...match, rounds: [...match.rounds.slice(0, index), round] }
    show.watched = {}
    show.finished = {}
    mark(true)
    if (show.paused) controls.pause(false)
    message('')
    show.turnByTurn = once
    tell = onBeat
    told = ''
    rested = 0
    seeking.route(index, beat - 1, 0.02)
  }

  /** Once per frame: after the last beat it rests for a moment and begins again. */
  function watch(milliseconds) {
    if (!kept) return
    const holds = show.paused || show.turnByTurn
    const now = `${show.beatIndex} ${holds}`
    if (now !== told) tell(show.beatIndex + 1, holds)
    told = now
    if (holds || !show.held) return
    rested += milliseconds * show.speed
    if (rested < REST) return
    rested = 0
    seeking.route(show.roundIndex, 0, 0.02)
  }

  /** Stops the picture where it is, or lets it run on. */
  function hold(on) {
    if (!kept) return
    show.turnByTurn = false
    if (show.paused !== on) controls.pause(on)
  }

  function stop() {
    if (!kept) return
    const { paused, ...before } = kept
    kept = null
    show.preview = false
    show.turnByTurn = before.turnByTurn
    Object.assign(show, { match: before.match, watched: before.watched, finished: before.finished })
    mark(false)
    message('')
    if (!before.match.b) {
      fighters.b.name = undefined
      follow.introduce(before.match)
    }
    seeking.goBackTo(before)
    if (paused) controls.pause(true)
    follow.resume()
  }

  /** The log and the round tabs belong to the real match, so they rest meanwhile. */
  function mark(on) {
    label.hidden = !on
    stageEl.classList.toggle('preview', on)
    $('log').inert = on
    $('jump').inert = on
  }

  return { start, stop, hold, watch }
}

/** A preview must never pass for the real fight. */
function createLabel() {
  const label = document.createElement('div')
  label.id = 'preview'
  label.hidden = true
  label.setAttribute('role', 'status')
  label.innerHTML = '<b>PREVIEW</b> <span>not the real fight</span>'
  return label
}
