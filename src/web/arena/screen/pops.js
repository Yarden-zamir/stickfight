import { $ } from '../lib/dom.js'
import { V3, clamp, random } from '../lib/math.js'

export function createPops({ stageEl, stage }) {
  const { camera } = stage

  // Scratch values, so that a frame allocates little
  const screenPoint = V3()

  let pops = []

  function pop(text, point, cls = '', color = '#fff', size = 34, life = 1) {
    const el = document.createElement('div')
    el.className = 'pop ' + cls
    el.textContent = text
    el.style.color = color
    $('pops').append(el)
    if (pops.length > 22) pops.shift().el.remove()
    pops.push({ el, p: point.clone(), l: life, life, size, rot: random(5, -5), rise: random(1.5, 0.8) })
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

  /** Numbers and words fly up from their point in the ring, below the bars and never on top of each other. */
  function placePops(roof) {
    const W = stageEl.clientWidth
    const H = stageEl.clientHeight
    const z = clamp(W / 1100, 0.46, 1.1)
    const taken = []
    for (const p of pops) {
      const k = p.l / p.life
      const grow = 1 + clamp(k - 0.84) * 5
      p.el.style.fontSize = p.size * z + 'px'
      p.el.style.opacity = clamp(k * 3)
      const w = p.el.offsetWidth * grow
      const h = p.el.offsetHeight * grow
      screenPoint.copy(p.p).project(camera)
      const x = clamp((screenPoint.x * 0.5 + 0.5) * W, w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4))
      let y = clamp((-screenPoint.y * 0.5 + 0.5) * H, roof + h / 2, H - 26)
      for (const q of [...taken, ...taken, ...taken])
        if (Math.abs(x - q.x) < (w + q.w) / 2 && Math.abs(y - q.y) < (h + q.h) / 2) y = q.y + (h + q.h) / 2 + 2
      taken.push({ x, y, w, h })
      p.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${p.rot}deg) scale(${grow})`
    }
  }

  return { clearPops, pop, placePops, agePops }
}
