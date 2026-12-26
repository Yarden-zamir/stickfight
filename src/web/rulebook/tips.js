import { icon } from './icons.js'
import { esc } from './names.js'

/** Opens a card for anything with data-t, on hover, focus or tap. Cards stay while the pointer is on them, and open further cards.
    A click pins the card. Escape or a click elsewhere closes everything. */
export function tips(root, explain) {
  const open = []
  let waiting = ''
  let opener = 0
  let closer = 0
  let pinned = false
  let seq = 0
  const sig = el =>
    [el.dataset.t, el.dataset.k, el.dataset.x, el.dataset.i, el.dataset.b, el.closest('[data-s]')?.dataset.s].join()
  const levelOf = el => {
    const t = el.closest('.tip')
    return t ? +t.dataset.level + 1 : 0
  }
  const cut = n => {
    while (open.length > n) {
      const o = open.pop()
      o.tip.remove()
      o.el.classList.remove('looked')
      o.el.removeAttribute('aria-describedby')
    }
    if (!open.length) pinned = false
  }
  function show(el) {
    const n = levelOf(el)
    if (!el.isConnected || open[n]?.sig === sig(el)) return cut(n + 1)
    const side = el.closest('[data-s]')?.dataset.s || 'a'
    const c = explain(el.dataset.t, el.dataset, side)
    if (!c) return
    cut(n)
    const tip = document.createElement('div')
    tip.className = 'tip'
    tip.role = 'tooltip'
    tip.id = 'tip' + ++seq
    tip.dataset.level = n
    tip.dataset.s = side
    tip.innerHTML = `<div class="th ${c.kind ? 'k-' + c.kind : ''}">${c.art ? `<span class="ta">${c.art}</span>` : `<span class="opd ${c.who || ''}">${icon(c.icon)}</span>`}<b>${esc(c.title)}</b><button class="bk" aria-label="${n ? 'Back' : 'Close'}">${n ? '‹' : '×'}</button></div><div class="tb">${c.html}</div>`
    const full = document.fullscreenElement
    ;(full && full.contains(el) ? full : root).append(tip)
    el.setAttribute('aria-describedby', tip.id)
    el.classList.add('looked')
    open.push({ el, tip, sig: sig(el) })
    put(tip, el, n)
  }
  function put(tip, el, n) {
    // next to the element, or next to the card it opened from, so that both stay readable
    // or, where many cards lie side by side to choose from, next to all of them
    const a = el.getBoundingClientRect()
    const up = n ? open[n - 1].tip.getBoundingClientRect() : (el.closest('[data-aside]') ?? el).getBoundingClientRect()
    const w = tip.offsetWidth
    const h = tip.offsetHeight
    const W = innerWidth
    const H = innerHeight
    const gap = 9
    const clamp = (v, m) => Math.max(6, Math.min(v, m - 6))
    const side = [
      [up.right + gap, a.top - 14],
      [up.left - w - gap, a.top - 14],
    ]
    const flat = [
      [a.left - 10, a.top - h - gap],
      [a.left - 10, a.bottom + gap],
    ]
    const fits = ([x, y], i) => (i === 0 ? x + w <= W - 6 : x >= 6)
    const fitsV = ([, y], i) => (i ? y + h <= H - 6 : y >= 6)
    const wide = n > 0 || el.matches('.cd,.cond')
    const s = side.find(fits)
    const v = flat.find(fitsV)
    const [x, y] = (wide ? s || v : v || s) || flat[1]
    tip.style.left = clamp(x, W - w) + 'px'
    tip.style.top = clamp(y, H - h) + 'px'
  }
  const later = (n, ms = 320) => {
    clearTimeout(closer)
    closer = setTimeout(() => cut(n), ms)
  }
  /** Where the mouse was last. Things that appear under a resting mouse also send pointerover, but nobody pointed at them. */
  let mouse = ''
  let appeared = false
  const place = e => [e.clientX, e.clientY].join()
  document.addEventListener('pointermove', e => {
    const moved = mouse && mouse !== place(e)
    mouse = place(e)
    if (!moved || !appeared || e.pointerType === 'touch') return
    appeared = false
    pointAt(e.target)
  })
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return
    appeared = !mouse || mouse === place(e)
    pointAt(e.target, appeared)
  })
  /** resting: the mouse did not go there itself. Then a card may close, but none opens. */
  function pointAt(target, resting) {
    const under = resting && target.closest?.('[data-t]')
    if (under && waiting === sig(under)) return // it only moved a little when the mouse came
    const el = resting || document.body.classList.contains('dragging') ? null : target.closest?.('[data-t]')
    const tip = target.closest?.('.tip')
    if (el && waiting === sig(el)) return // a label that redraws itself under the pointer fires this again and again
    clearTimeout(opener)
    clearTimeout(closer)
    waiting = ''
    if (el) {
      const n = levelOf(el)
      if (pinned && !n) return
      if (open[n]?.sig === sig(el)) return later(n + 1)
      later(n, 420)
      waiting = sig(el)
      opener = setTimeout(
        () => {
          clearTimeout(closer)
          waiting = ''
          show(el)
        },
        open.length ? 170 : 280,
      )
    } else if (tip) later(+tip.dataset.level + 1, 420)
    else if (!pinned) later(0)
  }
  /* Fingers are wide. A tap beside something small counts for the nearest thing within reach, a tap outside an open card only closes it,
     holding a button explains it, and a card can be pulled down like any sheet. */
  const isPhone = () => document.body.classList.contains('phone')
  let hold = 0
  let held = -1e6
  let from = { x: 0, y: 0 }
  let pull = null
  const nearest = (x, y, from, reach) => {
    let best = null
    let d0 = reach
    for (const el of from.querySelectorAll('[data-t],.tl')) {
      if (el.matches('.cs,.pipes,#spd') || (!el.offsetParent && !el.closest('svg'))) continue
      const q = el.getBoundingClientRect()
      if (!q.width || q.width > 260 || (el.matches('.wd') && !el.textContent)) continue
      const d = Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom))
      if (d < d0) {
        const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)
        if (top && (top === el || el.contains(top) || top.contains(el))) {
          d0 = d
          best = el
        }
      }
    }
    return best
  }
  document.addEventListener(
    'click',
    e => {
      if (!isPhone()) return
      if (performance.now() - held < 700) {
        held = 0
        e.preventDefault()
        return e.stopImmediatePropagation()
      }
      const at = e.target
      const tip = at.closest?.('.tip')
      if (!at.closest) return
      if (open.length && !tip) {
        e.preventDefault()
        e.stopImmediatePropagation()
        const el = isPressed(at) ? null : at.closest('[data-t]:not(button)')
        cut(0)
        if (el && !at.closest('canvas')) {
          show(at.closest('.pipes .cd[data-t]') || el)
          pinned = true
        }
        return
      } // never also pauses the fight
      if (at.closest('button,a,input,textarea,[data-t]')) return
      const area = tip || at.closest('#stage,#log')
      if (!area) return
      const el = nearest(e.clientX, e.clientY, tip ? tip.querySelector('.tb') : area, at.closest('canvas') ? 7 : 20)
      if (!el) return
      e.preventDefault()
      e.stopImmediatePropagation()
      show(el)
      pinned = true
    },
    true,
  )
  document.addEventListener('pointerdown', e => {
    if (!isPhone() || !e.isPrimary) return
    const b = e.target.closest?.('button[data-t],#spd') || (isPressed(e.target) && e.target.closest('[data-t]'))
    clearTimeout(hold)
    from = { x: e.clientX, y: e.clientY }
    if (b && !b.closest('.tip,#jump,#track'))
      hold = setTimeout(() => {
        held = performance.now() + 1e6
        cut(0)
        show(b)
        pinned = true
        navigator.vibrate?.(12)
      }, 480)
    const h = e.target.closest?.('.th')
    if (h && !e.target.closest('.bk')) {
      pull = { tip: h.parentElement, y: e.clientY, d: 0 }
      h.setPointerCapture(e.pointerId)
    }
  })
  document.addEventListener('pointermove', e => {
    if (pull) {
      pull.d = Math.max(0, e.clientY - pull.y)
      pull.tip.style.transform = `translateY(${pull.d}px)`
      pull.tip.style.animation = 'none'
    }
  })
  /** Something that a press does something else with, so its rule card opens when it is held. */
  const isPressed = target => !!target.closest?.('.build button, .cell[role="button"], .options')
  // A finger that moves drags or scrolls, it does not ask.
  document.addEventListener('pointermove', e => {
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) clearTimeout(hold)
    if (open.length && document.body.classList.contains('dragging')) cut(0)
  })
  const release = () => {
    clearTimeout(hold)
    if (held > performance.now()) held = performance.now()
    if (pull) {
      const p = pull
      pull = null
      if (p.d > 70) cut(0)
      else p.tip.style.transform = ''
    }
  }
  document.addEventListener('pointerup', release)
  document.addEventListener('pointercancel', () => {
    release()
    held = 0
  })
  document.addEventListener('contextmenu', e => {
    if (isPhone() && e.target.closest?.('button,#stage,.cell')) e.preventDefault()
  })
  document.addEventListener('click', e => {
    const el =
      (document.body.classList.contains('phone') && e.target.closest?.('.pipes .cd[data-t]')) ||
      e.target.closest?.('[data-t]')
    waiting = '' // fingers are wide: on a phone a tap means the whole card
    clearTimeout(opener)
    clearTimeout(closer)
    if (e.target.closest?.('.bk')) return cut(+e.target.closest('.tip').dataset.level)
    if (!el) {
      if (!e.target.closest?.('.tip')) cut(0)
      return
    }
    const inner = e.target.closest('button:not(.tl), a')
    if (inner && inner !== el && el.contains(inner)) return cut(0) // a button in something explained is still a button
    if (el.matches('button:not(.tl),a,input,textarea,select') || (isPressed(el) && !el.matches('.tl'))) return cut(0)
    show(el)
    pinned = true
  })
  document.addEventListener('focusin', e => {
    const el = e.target.closest?.('[data-t]')
    if (el && el === e.target && el.matches(':focus-visible')) show(el)
    else if (performance.now() - held < 700)
      return // letting go of a held card gives it the focus
    else if (!el && !e.target.closest?.('.tip')) cut(0)
  })
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && open.length) {
      const o = open[0].el
      cut(0)
      if (document.activeElement?.closest?.('.tip')) o.focus?.()
    }
  })
  document.documentElement.addEventListener('pointerleave', () => pinned || later(0))
  addEventListener('scroll', () => cut(0), { passive: true })
  addEventListener('resize', () => cut(0))
  document.addEventListener('fullscreenchange', () => cut(0))
  return {
    close: () => cut(0),
    get open() {
      return open.length
    },
  }
}
