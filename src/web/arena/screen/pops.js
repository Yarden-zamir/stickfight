import { $ } from '../lib/dom.js'
import { V3, clamp, random } from '../lib/math.js'

const MOST = 22
/** How far from its place a word may move to find room, as a part of the height. Further away it says nothing any more. */
const FAR = 0.4

const overlap = (p, q) => Math.abs(p.x - q.x) < (p.w + q.w) / 2 && Math.abs(p.y - q.y) < (p.h + q.h) / 2

/** Numbers and words that fly up from the fighters. */
export function createPops({ stageEl, stage, fighters }) {
  const { camera } = stage

  // Scratch values, so that a frame allocates little
  const screenPoint = V3()

  let pops = []

  /** side: the fighter it is about. */
  function pop(side, text, point, cls = '', color = '#fff', size = 34, life = 1) {
    const el = document.createElement('div')
    el.className = 'pop ' + cls
    el.textContent = text
    el.style.color = color
    $('pops').append(el)
    if (pops.length > MOST) pops.shift().el.remove()
    pops.push({ el, side, p: point.clone(), l: life, life, size, rot: random(5, -5), rise: random(1.5, 0.8) })
  }

  function clearPops() {
    pops.forEach(p => p.el.remove())
    pops = []
  }

  function agePops(dt) {
    for (const p of pops) {
      p.p.y += p.rise * dt
      p.l -= dt
    }
    pops = pops.filter(p => p.l > 0 || p.el.remove())
  }

  const onScreen = (point, width) => (screenPoint.copy(point).project(camera).x * 0.5 + 0.5) * width

  /** When both fighters have something to show, each keeps to its own side of the picture: [from, to] for each. */
  function zones(width) {
    const all = { a: [0, width], b: [0, width] }
    if (!['a', 'b'].every(side => pops.some(p => p.side === side))) return all
    const [a, b] = [onScreen(fighters.a.pos, width), onScreen(fighters.b.pos, width)]
    const middle = clamp((a + b) / 2, width * 0.35, width * 0.65)
    const [left, right] = a <= b ? ['a', 'b'] : ['b', 'a']
    return { [left]: [0, middle], [right]: [middle, width] }
  }

  /** The free height closest to where a box wants to be, or null. */
  function freeHeight(box, taken, top, bottom) {
    const inWay = taken.filter(q => Math.abs(box.x - q.x) < (box.w + q.w) / 2)
    const heights = [box.y, ...inWay.flatMap(q => [-1, 1].map(way => q.y + way * ((box.h + q.h) / 2 + 1)))]
    return heights
      .filter(y => y >= top + box.h / 2 && y <= bottom - box.h / 2 && !inWay.some(q => overlap({ ...box, y }, q)))
      .reduce((best, y) => (best === null || Math.abs(y - box.y) < Math.abs(best - box.y) ? y : best), null)
  }

  /** Once per frame. roof: the height of the bars. obstacles: what else is on the picture, as { x, y, w, h } around their middle. */
  function placePops(roof, obstacles) {
    if (!pops.length) return
    const W = stageEl.clientWidth
    const H = stageEl.clientHeight
    const z = clamp(W / 1100, 0.46, 1.1)
    const zone = zones(W)
    const taken = obstacles()
    for (const p of pops) {
      const k = p.l / p.life
      const grow = 1 + clamp(k - 0.84) * 5
      p.el.style.fontSize = p.size * z + 'px'
      const width = p.el.offsetWidth * grow
      const height = p.el.offsetHeight * grow
      const lean = Math.sin(Math.abs(p.rot) * (Math.PI / 180))
      const [w, h] = [width + height * lean, height + width * lean]
      const [from, to] = zone[p.side]
      const wanted = onScreen(p.p, W) // leaves the height in screenPoint
      const x = clamp(
        clamp(wanted, from + w / 2 + 4, Math.max(from + w / 2 + 4, to - w / 2 - 4)),
        w / 2 + 4,
        Math.max(w / 2 + 4, W - w / 2 - 4),
      )
      const bottom = H - 8
      const y = clamp((-screenPoint.y * 0.5 + 0.5) * H, roof + h / 2, Math.max(roof + h / 2, bottom - h / 2))
      const free = freeHeight({ x, y, w, h }, taken, roof, bottom)
      const fits = free !== null && Math.abs(free - y) < H * FAR
      p.el.style.opacity = fits ? clamp(k * 3) : 0
      if (!fits) continue
      taken.push({ x, y: free, w, h })
      p.el.style.transform = `translate(${x}px,${free}px) translate(-50%,-50%) rotate(${p.rot}deg) scale(${grow})`
    }
  }

  return { clearPops, pop, placePops, agePops }
}
