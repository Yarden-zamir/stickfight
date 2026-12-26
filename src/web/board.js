// Draws a deck as a board of cards joined by pipes, and moves the spark through it.
import { tagOf } from './rulebook/face.js'
import { COLS, ROWS, SIDES, START, exits, isGate, neighbours } from '../engine/index.js'

export const ARROW = { up: '↑', down: '↓', left: '←', right: '→' }
const INK = '#0b0712'
const PIPE = {
  0: '#19b35a',
  1: '#3a8dff',
  2: '#b05cff',
  else: '#f0483e',
  miss: '#f0483e',
  out: '#19b35a',
  plain: '#cbbce6',
}
const TAG = { out: '✓', miss: '✗' }

/** All cells in reading order. */
const CELLS = Array.from(
  { length: COLS * ROWS },
  (_, i) => String.fromCharCode(65 + (i % COLS)) + (Math.floor(i / COLS) + 1),
)

/** el becomes the board. html(card, i) draws a card, start is what stands on START. mini is the small board of the arena. */
export function makeBoard(el, deck, { mini = false, html, start = 'START' }) {
  const top = {} // the card that counts on each cell: later cards cover earlier ones
  const depth = {}
  deck.forEach(({ at }, i) => {
    top[at] = i
    depth[at] = (depth[at] || 0) + 1
  })

  function drawCell(at) {
    const i = top[at]
    const empty = i === undefined
    const label = mini ? '' : `<em>${at}</em>`
    const pile =
      !mini && depth[at] > 1 ? `<span class="pile" data-t="pile" data-x="${at}">+${depth[at] - 1}</span>` : ''
    return `<div class="cell ${empty ? 'empty' : ''}" data-at="${at}">${empty ? label : html(deck[i], i)}${pile}</div>`
  }

  el.classList.add('pipes')
  el.classList.toggle('mini', mini)
  el.innerHTML =
    CELLS.map(drawCell).join('') +
    `<svg class="net" aria-hidden="true"></svg><div class="start k-start" data-t="start" ${mini ? '' : 'tabindex="0"'}>${start}</div><div class="spark"></div>`
  const cells = Object.fromEntries([...el.querySelectorAll('.cell')].map(cell => [cell.dataset.at, cell]))
  const net = el.querySelector('.net')
  const spark = el.querySelector('.spark')
  const startEl = el.querySelector('.start')

  /** Middle and half size of a card. */
  function boxOf(i) {
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = cells[deck[i].at]
    const w = offsetWidth / 2
    const h = offsetHeight / 2
    return { x: offsetLeft + w, y: offsetTop + h, w, h }
  }

  /** The card that a way leads to, or undefined. */
  function next(i, way) {
    const [, side] = exits(deck[i]).find(([exit]) => exit === way)
    return top[neighbours(deck[i].at)[side]]
  }

  let pipe = {} // both ends of every pipe, by card and way
  let home = [0, 0] // where the spark waits on START
  let rest = null // the card under the spark, so that it stays there when the board changes size

  /** Draws the pipes. The browser says where the cards are, so this runs again whenever the board changes its size. */
  function lay() {
    if (!el.offsetWidth) return
    const entry = cells[START]
    const door = startEl.offsetLeft + startEl.offsetWidth
    home = [startEl.offsetLeft + startEl.offsetWidth / 2, entry.offsetTop + entry.offsetHeight / 2]
    startEl.style.top = home[1] + 'px'
    pipe = {}
    const pipes = Object.values(top).flatMap(i =>
      exits(deck[i]).map(([way, side]) => ({ i, way, side, edge: edgeOf(i, side) })),
    )
    const first = `<path class="pg on" data-k="s" d="M${door},${home[1]}H${entry.offsetLeft - 2}" stroke="#ffd23f" stroke-width="${mini ? 3 : 6}"/>`
    net.innerHTML = first + pipes.map(one => drawPipe(one, pipes)).join('')
    go(rest == null ? home : mid(rest))
  }

  /** Two cells that are joined, or a cell and the side where the board ends. The same for both directions. */
  const edgeOf = (i, side) => [deck[i].at, neighbours(deck[i].at)[side] ?? side].sort().join()

  function drawPipe({ i, way, side, edge }, all) {
    const [dx, dy] = SIDES[side]
    const k = mini ? 0.5 : 1
    const box = boxOf(i)
    const cell = neighbours(deck[i].at)[side]
    const goal = top[cell]
    const leads = goal !== undefined
    // Pipes between the same two cells run side by side.
    const beside = all.filter(other => other.edge === edge)
    const lane = beside.findIndex(other => other.i === i && other.way === way) - (beside.length - 1) / 2
    const off = lane * (dx ? (mini ? 8 : 22) : mini ? 11 : 30)
    let length = cell ? (mini ? 6 : 12) : mini ? 4 : 9
    if (leads) {
      const to = boxOf(goal)
      length = dx ? Math.abs(to.x - box.x) - to.w - box.w : Math.abs(to.y - box.y) - to.h - box.h
    }
    const from = [box.x + dx * box.w + (dy ? off : 0), box.y + dy * box.h + (dx ? off : 0)]
    const to = [from[0] + dx * length, from[1] + dy * length]
    const id = i + '-' + way
    pipe[id] = [from, to]

    const only = way === 'out' && !deck[i].miss
    const color = PIPE[only ? 'plain' : way]
    const tip = 7 * k
    const neck = [to[0] - dx * tip, to[1] - dy * tip]
    const wing = sign => [neck[0] + sign * dy * tip - dx * tip * 0.3, neck[1] + sign * dx * tip - dy * tip * 0.3]
    const line = `M${from}L${leads ? neck : to}`
    const dashes = leads ? '' : `stroke-dasharray="${3 * k} ${3 * k}"`
    const head = leads
      ? `<path d="M${to}L${wing(-1)}L${wing(1)}z" fill="${color}" stroke="${INK}" stroke-width="${2 * k}"/>`
      : ''
    const [x, y] = [(from[0] + to[0]) / 2 - dx * 3, (from[1] + to[1]) / 2 - dy * 3]
    const tag =
      mini || only
        ? ''
        : `<circle cx="${x}" cy="${y}" r="8" fill="${color}" stroke="${INK}" stroke-width="2"/><text x="${x}" y="${y + 3.8}">${TAG[way] ?? tagOf(deck[i], way)}</text>`
    return `<g class="pg" data-k="${id}" ${mini ? '' : 'data-t="pipe"'}><path d="${line}" stroke="${INK}" stroke-width="${13 * k}" stroke-linecap="round"/><path d="${line}" stroke="${color}" stroke-width="${6.5 * k}" ${dashes}/>${head}${tag}</g>`
  }

  /** Moves the spark to a point. */
  const go = p => {
    spark.style.transform = `translate(${p[0]}px,${p[1]}px)`
    const box = el.parentElement
    if (!mini && box.scrollWidth > box.clientWidth + 4)
      box.scrollLeft += (p[0] - box.clientWidth / 2 - box.scrollLeft) * 0.12
  }
  /**
   * Every move that the next beat could reach from a card, whatever the gates say.
   * could: what the engine says was possible. Other moves are passed through.
   */
  function reach(from, worked, could) {
    const cards = new Set()
    const pipes = new Set()
    const seen = new Set()
    const visit = i => {
      if (i == null) {
        if (seen.has('s')) return
        seen.add('s')
        return visit(top[START])
      }
      if (seen.has(i)) return
      seen.add(i)
      if (!isGate(deck[i])) {
        if (!could || could.includes(i)) return cards.add(i)
        const w = deck[i].miss ? 'miss' : 'out'
        pipes.add(i + '-' + w)
        return visit(next(i, w))
      }
      for (const [way] of exits(deck[i])) {
        pipes.add(i + '-' + way)
        visit(next(i, way))
      }
    }
    if (from == null || top[deck[from].at] !== from) visit(null)
    else {
      const way = worked === false && deck[from].miss ? 'miss' : 'out'
      pipes.add(from + '-' + way)
      visit(next(from, way))
    }
    return { cards, pipes }
  }
  /** The middle of a card. */
  const mid = i => {
    const { x, y } = boxOf(i)
    return [x, y]
  }
  /** The way of the spark as points, from the path that the engine reported. */
  function route(path, from) {
    const r = [{ p: from == null ? home : mid(from) }]
    const ends = k => pipe[k] || [home, home]
    let key = null // same length on every board, also before it has a size
    path.forEach((q, n) => {
      if (q.card == null) {
        if (key) r.push({ p: ends(key)[1], key })
        r.push({ p: home, jump: !!key, start: true })
        key = 's'
        return
      }
      if (key && key !== 's') r.push({ p: ends(key)[0], key }, { p: ends(key)[1], key })
      if (n || from == null) r.push({ p: mid(q.card), card: q.card, exit: q.exit, why: q.why, saw: q.saw })
      key = q.exit == null ? null : q.card + '-' + q.exit
    })
    if (key && key !== 's') r.push({ p: ends(key)[0], key }, { p: ends(key)[1], key })
    return r
  }
  function paint({ near, lit = new Map(), now = null, pipes = new Set(), start = null } = {}) {
    rest = now
    startEl.classList.toggle('near', start === 'near')
    startEl.classList.toggle('now', start === 'now')
    el.querySelectorAll('[data-i]').forEach(c => {
      const i = +c.dataset.i
      const on = lit.get(i)
      c.classList.toggle('near', !!near?.cards.has(i))
      c.classList.toggle('now', now === i)
      c.classList.toggle('lit', lit.has(i))
      c.classList.toggle('pass', !!on?.why)
      c.querySelectorAll('.br').forEach(b =>
        b.classList.toggle('take', on?.exit != null && b.dataset.b === String(on.exit)),
      )
    })
    el.querySelectorAll('.pg').forEach(g => {
      g.classList.toggle('on', pipes.has(g.dataset.k) || (g.dataset.k === 's' && pipes.has('s')))
      g.classList.toggle('may', !!near?.pipes.has(g.dataset.k))
    })
  }
  const eye = (e, on) => {
    const c = e.target.closest?.('[data-i]')
    if (c && el.contains(c))
      net.querySelectorAll(`[data-k^="${c.dataset.i}-"]`).forEach(g => g.classList.toggle('eye', on))
  }
  el.onpointerover = e => eye(e, true)
  el.onpointerout = e => eye(e, false)
  new ResizeObserver(lay).observe(el)
  lay()
  return {
    next,
    topOf: c => top[c],
    go,
    mid,
    reach,
    route,
    paint,
    get home() {
      return home
    },
  }
}
