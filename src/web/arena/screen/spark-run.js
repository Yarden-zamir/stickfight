import { KIND, title } from '../../rulebook/index.js'
import { esc } from '../lib/dom.js'
import { clamp } from '../lib/math.js'
import { SIDES } from '../lib/ring.js'

const HOP = 0.06 // seconds per pipe
const STANDS_UP = 0.84 // a fighter on the floor is nearly up again: only then the blow may come

/** The sparks run through the pipes before a blow and light up what they pass: gates first, then the move. */
export function createSparkRun({ show, fighters, cards, boards, texts, sound }) {
  const { art, card, rulebook } = cards
  const { options, tell, playSlot, whyNoMove } = boards
  const { moveName } = texts
  let trips = {}
  let arrives = 0 // when the blow may come

  function sendSparks() {
    arrives = 0
    trips = {}
    for (const side of SIDES) {
      const { floorClock, stunned, hp } = fighters[side]
      if (floorClock != null && !stunned && hp > 0) arrives = Math.max(arrives, STANDS_UP - floorClock)
      if (show.beat[side].puppet) {
        tell(side, 'You decide')
        for (const board of show.boards[side]) {
          board.paint()
          board.go(board.home)
        }
        continue
      }
      const next = options(side, show.beatIndex)
      if (show.beat[side].move === 'stunned') {
        tell(side, 'Stunned: loses this beat')
        for (const board of show.boards[side]) {
          board.paint({ now: next.from })
          board.go(next.from == null ? board.home : board.mid(next.from))
        }
        continue
      }
      tell(side, 'Next: ' + next.text)
      const trip = (trips[side] = planTrip(side, next))
      arrives = Math.max(arrives, trip.at.at(-1))
      show.boards[side].forEach((board, k) => {
        board.paint({ start: next.start, near: next.near, now: next.from })
        board.go(trip.routes[k][0].p)
      })
    }
  }

  /** at: when the spark reaches each point of its way. go: when it leaves it again. */
  function planTrip(side, { from, near, start }) {
    const path = show.beat[side].path || []
    const trip = {
      done: 0,
      lit: new Map(),
      pipes: new Set(),
      near,
      start,
      // Asked again every time, because a board may change its size on the way.
      get routes() {
        return show.boards[side].map(board => board.route(path, from))
      },
    }
    const points = trip.routes[0]
    let at = points.some(point => point.exit != null && !point.why) ? 0.14 : 0.05
    let gates = 0
    trip.at = []
    trip.go = []
    points.forEach((point, i) => {
      if (i) at += HOP
      trip.at.push(at)
      // The spark rests on a gate long enough to read it. The first gate takes longest.
      if (i && point.card != null && point.exit != null) at += point.why ? 0.1 : gates++ ? 0.22 : 0.42
      trip.go.push(at)
    })
    return trip
  }

  /** Something else needs time before the blow: the sparks wait for it. */
  const holdSparks = until => (arrives = Math.max(arrives, until))

  /** Moves both sparks. True when they are there. */
  function moveSparks() {
    const { t } = show
    for (const side of SIDES) {
      const trip = trips[side]
      if (!trip) continue
      const { routes, at, go } = trip
      const last = routes[0].length - 1
      const here = Math.max(
        0,
        at.findLastIndex(time => time <= t),
      )
      if (t >= at[0]) for (; trip.done <= here; trip.done++) pass(side, trip, routes[0][trip.done])
      const way = here < last ? clamp((t - go[here]) / HOP) : 0
      routes.forEach((route, k) => {
        const { p } = route[here]
        const next = route[here + 1]
        const moves = next && !next.jump
        show.boards[side][k].go(moves ? [p[0] + (next.p[0] - p[0]) * way, p[1] + (next.p[1] - p[1]) * way] : p)
      })
    }
    return t > arrives + 0.08
  }

  /** The spark reaches a point: its pipe lights up, and a card shows what it said. */
  function pass(side, trip, point) {
    const { lit, pipes, start, near } = trip
    if (point.key) pipes.add(point.key)
    if (point.start) pipes.add('s')
    if (point.card != null) {
      const c = show.round.decks[side][point.card]
      const why = point.why ? `<div class="combo n">${esc(point.why)}</div>` : ''
      lit.set(point.card, point)
      playSlot(side).innerHTML = why + card(c, point.card, 'show', c.if ? point.exit : null, point.saw)
      if (c.if) sound.play('gate', point.exit === 'else' ? 0 : point.exit + 1)
    }
    const arrived = point.card != null && point.exit == null
    const view = arrived ? { lit, pipes, now: point.card } : { lit, pipes, start, near }
    for (const board of show.boards[side]) board.paint(view)
  }

  /** What the sparks arrived at. A spark that found nothing is back at START, and one that is down stays where it was. */
  function showPlayed() {
    for (const side of SIDES) {
      const event = show.beat[side]
      if (event.puppet) {
        playSlot(side).innerHTML = puppetCard(event.move)
        tell(side, moveName(event.move))
        continue
      }
      const down = event.move === 'stunned'
      const scrap = event.move === 'scrap'
      if (scrap || down) {
        const now = down ? options(side, show.beatIndex).from : null
        const { lit, pipes } = trips[side] ?? {}
        for (const board of show.boards[side]) board.paint({ start: scrap && 'now', lit, pipes, now })
        playSlot(side).innerHTML = down ? downCard() : startCard(whyNoMove(side, event))
      }
      if (down) tell(side, 'Stunned')
      else tell(side, 'Plays ' + moveName(event.move) + (scrap ? ': ' + whyNoMove(side, event) : ''))
    }
  }

  const downCard = () =>
    `<div class="cd k-guard show none" data-t="stunned"><header><b>${title('stunned')}</b></header>${art('kneel')}<div class="if"><span class="any">loses this beat</span></div></div>`

  const puppetCard = move =>
    `<div class="cd k-${KIND[move] ?? 'start'} show" data-t="move:${move}"><header><b>${title(move)}</b></header>${art(move)}${rulebook.stats(move)}</div>`

  const startCard = why =>
    `<div class="cd k-start show " data-t="start"><header><b>${title('scrap')}</b><i>START</i></header>${art('scrap')}${rulebook.stats('scrap')}<div class="if"><span class="any">${why}</span></div></div>`

  /** Shows on the boards what the coming beat could be, a moment before this one is over. */
  function sayNext() {
    for (const side of SIDES) {
      if (show.beat[side].stunned) continue
      if (show.round.beats[show.beatIndex + 1][side].puppet) {
        tell(side, 'You decide')
        continue
      }
      const { text, start, near, from } = options(side, show.beatIndex + 1)
      tell(side, 'Next: ' + text)
      for (const board of show.boards[side]) board.paint({ start, near, now: from })
    }
  }

  return { sendSparks, holdSparks, moveSparks, showPlayed, sayNext }
}
