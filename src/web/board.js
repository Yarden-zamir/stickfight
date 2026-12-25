// Draws a deck as a board of cards joined by pipes, and moves the spark through it.
export const SIDES = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
export const ARROW = { up: '↑', down: '↓', left: '←', right: '→' }
const COLS = 4
const ROWS = 3
const START = 'A2'
const PIPE = {
  0: '#19b35a',
  1: '#3a8dff',
  2: '#b05cff',
  else: '#f0483e',
  miss: '#f0483e',
  out: '#19b35a',
  plain: '#cbbce6',
}
export const exits = c =>
  c.if ? [...c.if.map((t, i) => [i, t.go]), ['else', c.else]] : [['out', c.out], ...(c.miss ? [['miss', c.miss]] : [])]
const spot = at => [at.charCodeAt(0) - 65, +at[1] - 1]
const name = (x, y) => String.fromCharCode(65 + x) + (y + 1)

export function makeBoard(el, deck, { mini = false, html, start = 'START' }) {
  const top = {}
  deck.forEach((c, i) => (top[c.at] = i)) // later cards cover earlier ones
  const depth = {}
  deck.forEach(c => (depth[c.at] = (depth[c.at] || 0) + 1))
  let h = ''
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const at = name(x, y)
      const i = top[at]
      h += `<div class="cell ${i == null ? 'empty' : ''}" data-at="${at}">${i == null ? (mini ? '' : `<em>${at}</em>`) : html(deck[i], i)}${!mini && depth[at] > 1 ? `<span class="pile" data-t="pile" data-x="${at}">+${depth[at] - 1}</span>` : ''}</div>`
    }
  el.classList.add('pipes')
  el.classList.toggle('mini', mini)
  el.innerHTML =
    h +
    `<svg class="net" aria-hidden="true"></svg><div class="start k-start" data-t="start" ${mini ? '' : 'tabindex="0"'}>${start}</div><div class="spark"></div>`
  const cells = [...el.querySelectorAll('.cell')]
  const net = el.querySelector('.net')
  const spark = el.querySelector('.spark')
  const startEl = el.querySelector('.start')
  const at = i => {
    const [x, y] = spot(deck[i].at)
    const c = cells[y * COLS + x]
    return {
      x: c.offsetLeft + c.offsetWidth / 2,
      y: c.offsetTop + c.offsetHeight / 2,
      w: c.offsetWidth / 2,
      h: c.offsetHeight / 2,
    }
  }
  const next = (i, way) => {
    const go = way === 'else' || typeof way !== 'number' ? deck[i][way] : deck[i].if[way].go
    const [x, y] = spot(deck[i].at)
    const [dx, dy] = SIDES[go]
    return top[name(x + dx, y + dy)]
  }
  let pipe = {}
  let home = [0, 0]
  let rest = null // rest: the card under the spark, so that it stays there when the board changes size

  function lay() {
    if (!el.offsetWidth) return
    pipe = {}
    const k = mini ? 0.5 : 1
    const gx = cells[1].offsetLeft - cells[0].offsetLeft - cells[0].offsetWidth
    const st = cells[COLS]
    home = [startEl.offsetLeft + startEl.offsetWidth / 2, st.offsetTop + st.offsetHeight / 2]
    startEl.style.top = home[1] + 'px'
    const door = startEl.offsetLeft + startEl.offsetWidth
    // Pipes between the same two cells run side by side.
    const all = []
    const lanes = {}
    for (const i of Object.values(top))
      for (const [way, go] of exits(deck[i])) {
        const [x, y] = spot(deck[i].at)
        const [dx, dy] = SIDES[go]
        const j = top[name(x + dx, y + dy)]
        const edge = [x + ',' + y, x + dx + ',' + (y + dy)].sort().join('|')
        ;(lanes[edge] = lanes[edge] || []).push(all.length)
        all.push({ i, way, dx, dy, j, edge, x, y })
      }
    let out = `<path class="pg on" data-k="s" d="M${door},${home[1]}H${st.offsetLeft - 2}" stroke="#ffd23f" stroke-width="${6 * k}"/>`
    all.forEach((p, n) => {
      const c = at(p.i)
      const row = lanes[p.edge]
      const off = (row.indexOf(n) - (row.length - 1) / 2) * (p.dx ? (mini ? 8 : 22) : mini ? 11 : 30)
      const inside = p.x + p.dx >= 0 && p.x + p.dx < COLS && p.y + p.dy >= 0 && p.y + p.dy < ROWS
      const a = [c.x + p.dx * c.w + (p.dy ? off : 0), c.y + p.dy * c.h + (p.dx ? off : 0)]
      let len = gx
      if (p.j != null) {
        const d = at(p.j)
        len = p.dx ? Math.abs(d.x - c.x) - d.w - c.w : Math.abs(d.y - c.y) - d.h - c.h
      } else len = inside ? (mini ? 6 : 12) : mini ? 4 : 9
      const b = [a[0] + p.dx * len, a[1] + p.dy * len]
      const lone = p.way === 'out' && !deck[p.i].miss
      const col = PIPE[lone ? 'plain' : p.way]
      const tip = 7 * k
      const q = [b[0] - p.dx * tip, b[1] - p.dy * tip]
      const id = p.i + '-' + p.way
      pipe[id] = [a, b]
      const head = `M${b}L${[q[0] - p.dy * tip - p.dx * tip * 0.3, q[1] - p.dx * tip - p.dy * tip * 0.3]}L${[q[0] + p.dy * tip - p.dx * tip * 0.3, q[1] + p.dx * tip - p.dy * tip * 0.3]}z`
      const m = [(a[0] + b[0]) / 2 - p.dx * 3, (a[1] + b[1]) / 2 - p.dy * 3]
      const tag = { out: '✓', miss: '✗', else: 'E' }[p.way] ?? p.way + 1
      out += `<g class="pg" data-k="${id}" ${mini ? '' : 'data-t="pipe"'}><path d="M${a}L${p.j != null ? q : b}" stroke="#0b0712" stroke-width="${13 * k}" stroke-linecap="round"/><path d="M${a}L${p.j != null ? q : b}" stroke="${col}" stroke-width="${6.5 * k}" ${p.j == null ? `stroke-dasharray="${3 * k} ${3 * k}"` : ''}/>${p.j != null ? `<path d="${head}" fill="${col}" stroke="#0b0712" stroke-width="${2 * k}"/>` : ''}${!mini && !lone ? `<circle cx="${m[0]}" cy="${m[1]}" r="8" fill="${col}" stroke="#0b0712" stroke-width="2"/><text x="${m[0]}" y="${m[1] + 3.8}">${tag}</text>` : ''}</g>`
    })
    net.innerHTML = out
    go(rest == null ? home : mid(rest))
  }
  const go = p => {
    spark.style.transform = `translate(${p[0]}px,${p[1]}px)`
    const box = el.parentElement
    if (!mini && box.scrollWidth > box.clientWidth + 4)
      box.scrollLeft += (p[0] - box.clientWidth / 2 - box.scrollLeft) * 0.12
  }
  /** Every move that the next beat could reach from a card, whatever the gates say. */
  function reach(from, worked, could) {
    // could: what the engine says was possible; other moves are passed through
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
      if (!deck[i].if) {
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
  const mid = i => {
    const c = at(i)
    return [c.x, c.y]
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
