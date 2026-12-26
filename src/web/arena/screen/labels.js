import { NAMES } from '../../rulebook/index.js'
import { $, boxesIn, write } from '../lib/dom.js'
import { V3, clamp } from '../lib/math.js'
import { SIDES, otherSide } from '../lib/ring.js'

const GAP = 6
const EDGE = 8 // the outline of the letters is wider than their box
const LEAST = 11 // the smallest letters of a name
/** Everything a flying word has to stay away from. */
const SOLID = '#preview, #msg > *, #count.go > *, .mv, .say, .squeak, #cap > *, .cs .next, .cs .play > *, .cs .hand'
const overlap = (p, q) => Math.abs(p.x - q.x) < (p.w + q.w) / 2 + GAP && Math.abs(p.y - q.y) < (p.h + q.h) / 2

/** Labels that follow the fighters: the names of their moves and what they say before a round. */
export function createLabels({ stageEl, stage, show, fighters }) {
  const { camera } = stage

  // Scratch values, so that a frame allocates little
  const screenPoint = V3()

  /** During the last blow of a round only the words of the blow are on. */
  const obstacles = () =>
    boxesIn(stageEl, stageEl.classList.contains('film') ? '#msg > *' : SOLID).map(box => ({
      ...box,
      w: box.w + EDGE,
      h: box.h + EDGE,
    }))

  /** The middle of a label of this height that is right below the bars. */
  const highest = height => $('hud').offsetHeight + height / 2 + GAP

  /** A label in the middle over a point of the ring, below the bars and above the caption. */
  function place(el, point) {
    const [w, h] = [el.offsetWidth, el.offsetHeight]
    const { clientWidth: W, clientHeight: H } = stageEl
    screenPoint.copy(point).project(camera)
    const top = Math.max(H * 0.2, highest(h))
    const caption = $('cap')
    const bottom = (caption.offsetHeight ? caption.offsetTop : H - 14) - h / 2 - GAP
    return {
      el,
      w,
      h,
      fits: bottom >= top,
      low: Math.max(top, bottom),
      x: clamp((screenPoint.x * 0.5 + 0.5) * W, w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4)),
      y: clamp((-screenPoint.y * 0.5 + 0.5) * H, top, Math.max(top, bottom)),
    }
  }

  /** How far left and right a label of this width may go. */
  const sides = w => [w / 2 + 4, Math.max(w / 2 + 4, stageEl.clientWidth - w / 2 - 4)]

  const put = ({ el, x, y }) => (el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`)

  /** The names of the moves, at the feet. They stay beside the small boards and never lie on each other. */
  function nameMoves() {
    const labels = SIDES.map(side => {
      const { event, pos } = fighters[side]
      const el = $('m' + side)
      const name = show.phase === 'beat' && event ? (NAMES[event.move] ?? '') : ''
      write(el, name)
      if (!name || !el.offsetWidth) return null
      const label = place(el, V3(pos.x, pos.y - 0.35, pos.z + 0.5))
      if (screenPoint.z > 1) {
        // Behind the camera: the name waits at the edge where its fighter will come in.
        const [least, most] = sides(label.w)
        label.x = pos.x < fighters[otherSide(side)].pos.x ? least : most
        label.y = label.low
      }
      el.style.visibility = label.fits ? '' : 'hidden' // a long caption on a low screen says it as well
      return label.fits ? label : null
    }).filter(Boolean)
    if (!labels.length) return
    const boards = boxesIn(stageEl, '#preview, .cs .next, .cs .play > *, .cs .hand')
    const middle = stageEl.clientWidth / 2
    const makeRoom = label => {
      for (const board of boards) {
        const out = (board.w + label.w) / 2 + GAP
        if (overlap(label, board)) label.x = board.x < middle ? board.x + out : board.x - out
      }
    }
    labels.forEach(makeRoom)
    const [left, right] = labels.sort((p, q) => p.x - q.x)
    if (right && overlap(left, right)) {
      const missing = (left.w + right.w) / 2 + GAP * 2 - (right.x - left.x)
      left.x -= missing / 2
      right.x += missing / 2
      labels.forEach(makeRoom)
      if (overlap(left, right)) left.y = right.y - (left.h + right.h) / 2 - 2 // no room beside each other
    }
    labels.forEach(put)
  }

  /** What a fighter says before the round. */
  function sayTaunt(side) {
    const el = $('u' + side)
    const taunt = show.taunts.find(({ s }) => s === side)
    const on = show.phase === 'intro' && taunt && (side === 'a' ? show.t < 1.35 : show.t >= 1.35 && show.t < 2.7)
    el.hidden = !on
    if (!on) return
    write(el, taunt.text)
    const { pos, face } = fighters[side]
    const label = place(el, V3(pos.x + face * 1.6, 3.5, 0))
    // Beside the face, not on it.
    const cheek = (screenPoint.set(pos.x + face * 0.8, 2.7, 0).project(camera).x * 0.5 + 0.5) * stageEl.clientWidth
    const ahead = cheek + (face * label.w) / 2
    label.x = clamp(face > 0 ? Math.max(label.x, ahead) : Math.min(label.x, ahead), ...sides(label.w))
    for (const name of boxesIn(stageEl, '#msg > *')) {
      if (!overlap(label, name)) continue
      const beside = name.x + (name.w + label.w) / 2 + GAP * 2
      if (beside + label.w / 2 + 4 <= stageEl.clientWidth) label.x = beside
      else {
        const apart = (name.h + label.h) / 2 + GAP
        label.y = name.y - apart >= highest(label.h) ? name.y - apart : name.y + apart
      }
    }
    // Tall cards on a low screen: then it stands right below the bars, or stays unsaid.
    const cards = boxesIn(stageEl, '#deal > *')
    const covers = () => cards.some(card => overlap(label, card))
    if (covers()) label.y = highest(label.h)
    el.style.visibility = covers() ? 'hidden' : ''
    put(label)
  }

  /** The names over the bars get smaller until they fit, and the longest ones take two lines. */
  function fitName(side) {
    const el = $('n' + side)
    const width = el.parentElement.clientWidth
    const key = [el.textContent, width, $('v' + side).textContent.length].join()
    if (!width || el.dataset.k === key) return
    el.dataset.k = key
    el.style.fontSize = ''
    el.classList.remove('two')
    const size = parseFloat(getComputedStyle(el).fontSize)
    // The box rounds to whole pixels, so the letters themselves are measured.
    const letters = document.createRange()
    letters.selectNodeContents(el)
    const { paddingLeft, paddingRight } = getComputedStyle(el)
    const room = el.getBoundingClientRect().width - parseFloat(paddingLeft) - parseFloat(paddingRight)
    const fits = room / (letters.getBoundingClientRect().width + 0.5)
    if (fits >= 1) return
    el.style.fontSize = Math.max(LEAST, Math.floor(size * fits * 2) / 2 - 0.5) + 'px'
    el.classList.toggle('two', el.scrollWidth > el.clientWidth)
  }

  return { nameMoves, sayTaunt, fitName, obstacles }
}
