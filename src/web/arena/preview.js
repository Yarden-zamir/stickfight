import { $, message } from './lib/dom.js'

const NOBODY_YET = { name: 'Your rival', color: '#8fa3b8' }

/**
 * Plays a round that was only simulated, for a player who builds a board.
 * The match, its log and the lines of the crowd stay as they are, and stop() goes back to where the match was.
 */
export function createPreview({ stageEl, show, fighters, follow, rounds, seeking, controls }) {
  let kept = null
  const label = stageEl.appendChild(createLabel())

  function start(round) {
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
    rounds.beginRound(index)
  }

  function stop() {
    if (!kept) return
    const { paused, ...before } = kept
    kept = null
    show.preview = false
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
    const hud = $('hud')
    hud.style.paddingTop = ''
    if (on) hud.style.paddingTop = parseFloat(getComputedStyle(hud).paddingTop) + label.offsetHeight + 'px'
    stageEl.classList.toggle('preview', on)
    $('log').inert = on
    $('jump').inert = on
  }

  return { start, stop }
}

/** A band along the top edge, above the health bars. It brings its own look: a preview must never pass for the real fight. */
function createLabel() {
  const label = document.createElement('div')
  label.id = 'preview'
  label.hidden = true
  label.setAttribute('role', 'status')
  label.innerHTML = '<b>PREVIEW</b> <span>simulated, not the real fight</span>'
  label.style.cssText =
    'position:absolute;inset:0 0 auto;z-index:6;padding:2px 8px;background:#ffd23f;color:#15101f;' +
    'font-size:14px;line-height:22px;text-align:center;pointer-events:none'
  return label
}
