import { title } from '../../rulebook/index.js'
import { $, esc, keep, phone } from '../lib/dom.js'
import { clamp } from '../lib/math.js'
import { SIDES, calm } from '../lib/ring.js'

export function createPhone({ stageEl, picture, tooltips, show, texts, seeking }) {
  const { resize } = picture
  const { hints } = tooltips
  const { shortName } = texts
  const { goTo } = seeking

  const views = $('views')
  let wing = 0
  let drag = null
  let swiped = 0 // 1 is the left board, 0 the fight, -1 the right board

  function slideTo(p, ms = 0) {
    stageEl.style.setProperty('--p', p)
    stageEl.style.setProperty('--ms', ms + 'ms')
    stageEl.classList.toggle('wing', Math.abs(p) > 0.5)
  }

  function lookAt(v, ms = 260) {
    wing = v
    slideTo(v, ms)
    views.querySelectorAll('button').forEach(b => {
      const on = +b.dataset.v === v
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on)
    })
    for (const [s, q] of [
      ['a', 1],
      ['b', -1],
    ])
      $('d' + s).inert = phone.matches && v !== q
  }

  function arrange() {
    // the same two boards live under the fight on a big screen and beside it on a phone
    const on = phone.matches
    document.body.classList.toggle('phone', on)
    for (const side of SIDES) (on ? stageEl : document.querySelector('.decks')).append($('d' + side))
    lookAt(0, 0)
    resize()
  }

  phone.addEventListener('change', arrange)

  views.onclick = e => {
    const b = e.target.closest('button')
    if (b) lookAt(+b.dataset.v)
  }

  stageEl.addEventListener('pointerdown', e => {
    if (phone.matches && e.isPrimary) drag = { x: e.clientX, y: e.clientY, t: performance.now(), on: false }
  })

  stageEl.addEventListener('pointermove', e => {
    if (!drag || !e.isPrimary) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    if (!drag.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return (drag = null)
      if (Math.abs(dx) < 10) return
      drag.on = true
      stageEl.setPointerCapture(e.pointerId)
      hints.close()
    }
    const p = wing + dx / stageEl.clientWidth
    slideTo(Math.abs(p) > 1 ? Math.sign(p) * (1 + (Math.abs(p) - 1) * 0.12) : p) // the board follows the finger and resists at the end
  })

  const endDrag = e => {
    if (!drag?.on) return (drag = null)
    const dx = e.clientX - drag.x
    const fast = Math.abs(dx) / (performance.now() - drag.t) > 0.45
    const go = Math.abs(dx) > stageEl.clientWidth * 0.28 || fast ? Math.sign(dx) : 0
    swiped = performance.now()
    drag = null
    keep('swiped', 1)
    lookAt(clamp(wing + go, -1, 1), 220)
    if (go) navigator.vibrate?.(8)
  }

  stageEl.addEventListener('pointerup', endDrag)

  stageEl.addEventListener('pointercancel', () => {
    if (drag?.on) lookAt(wing, 200)
    drag = null
  })

  stageEl.addEventListener(
    'click',
    e => {
      if (performance.now() - swiped < 350) {
        e.stopPropagation()
        e.preventDefault()
      }
    },
    true,
  )

  arrange()

  if (phone.matches && !calm && !keep('swiped'))
    setTimeout(() => {
      if (wing || drag) return
      slideTo(0.16, 380)
      setTimeout(() => !wing && !drag && slideTo(-0.16, 520), 620)
      setTimeout(() => !wing && !drag && slideTo(0, 380), 1300)
    }, 4200) // shows once that there is something on both sides

  // On a phone the beats are a slider: put a finger anywhere on the row, slide to a beat, let go.
  let aimed = null

  const trackEl = $('track')

  const aimAt = e => {
    const all = [...trackEl.querySelectorAll('button')]
    const n = show.round.beats.length
    if (!all.length) return
    const i = clamp(
      all.findLastIndex(b => b.getBoundingClientRect().left - 1 <= e.clientX),
      0,
      n - 1,
    )
    if (aimed === i) return
    if (aimed != null) navigator.vibrate?.(4)
    aimed = i
    all.forEach((b, k) => b.classList.toggle('aim', k === i))
    const el = $('aim')
    const known = i <= (show.watched[show.roundIndex] ?? -1)
    const q = show.round.beats[i]
    el.hidden = false
    el.innerHTML = `Beat ${i + 1}${known ? `<small>${SIDES.map(side => `${esc(shortName(side))}: ${title(q[side].move)}${q[side].dmg ? ` −${q[side].dmg}` : ''}`).join('<br>')}</small>` : ''}`
    const w = el.offsetWidth / 2 + 6
    const sb = stageEl.getBoundingClientRect()
    el.style.transform = `translate(${clamp(all[i].getBoundingClientRect().left + all[i].offsetWidth / 2 - sb.left, w, sb.width - w)}px,${sb.height - 10}px) translate(-50%,-100%)`
  }

  const letGo = go => {
    if (aimed == null) return
    const i = aimed
    aimed = null
    $('aim').hidden = true
    trackEl.querySelectorAll('.aim').forEach(b => b.classList.remove('aim'))
    if (go) {
      goTo(show.roundIndex, i)
      navigator.vibrate?.(8)
    }
  }

  trackEl.addEventListener('pointerdown', e => {
    if (!phone.matches || !e.isPrimary || !show.round) return
    hints.close()
    trackEl.setPointerCapture(e.pointerId)
    aimAt(e)
  })

  trackEl.addEventListener('pointermove', e => {
    if (aimed != null) aimAt(e)
  })

  trackEl.addEventListener('pointerup', () => letGo(true))
  trackEl.addEventListener('pointercancel', () => letGo(false))

  $('track').onclick = e => {
    if (phone.matches) return
    const b = e.target.closest('button')
    if (b && show.round.beats[+b.dataset.b]) goTo(show.roundIndex, +b.dataset.b)
  }
}
