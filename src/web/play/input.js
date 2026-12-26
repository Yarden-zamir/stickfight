// Turns clicks, taps, keys and drags in the builder into its commands. It knows the page, not the rules.
import { neighbours } from '../../engine/index.js'
import { makeDraggable } from './drag.js'
import { ghost } from './panel.js'

const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }

/**
 * `commands` is what a player can do, see builder.js. `canBuild()` says whether the cards may change now, and
 * `kindAt(cell)` is the new card on a cell or null. Returns `{ dragging() }`.
 */
export function listen(el, { commands, canBuild, kindAt }) {
  const focus = name => el.querySelector(`[data-f="${name}"]`)?.focus()

  /* ---------- pointer ---------- */

  el.addEventListener('click', event => {
    const cell = event.target.closest('.host .cell[role="button"]')
    if (cell) return commands.choose(cell.dataset.at)
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const { act, take, group, way, go, ask, drop, tab, look, beat, foe } = button.dataset
    if (act) commands[act]()
    else if (take) commands.take(take)
    else if (group) showGroup(group)
    else if (way !== undefined) commands.turn(/^\d$/.test(way) ? Number(way) : way, go)
    else if (ask !== undefined) commands.ask(Number(ask))
    else if (drop !== undefined) commands.dropQuestion(Number(drop))
    else if (tab) commands.open(tab)
    else if (look) commands.look(look)
    else if (beat) commands.beat(Number(beat))
    else if (foe !== undefined) commands.foe(foe)
  })

  /** Scrolls the hand to one kind of card. */
  function showGroup(group) {
    commands.group(group)
    const strip = el.querySelector('.hand0')
    const fan = el.querySelector(`[data-fan="${group}"]`)
    for (const each of el.querySelectorAll('.fan')) each.classList.toggle('on', each === fan)
    strip.scrollTo({ left: fan.offsetLeft - strip.offsetLeft, behavior: 'smooth' })
  }

  const cellUnder = element => element?.closest('.cell[role="button"]')?.dataset.at
  const drag = makeDraggable(el, {
    take(target) {
      if (!canBuild()) return null
      const kind = target.closest('[data-take]')?.dataset.take
      if (kind) return { what: { kind }, face: ghost(kind) }
      const from = target.closest('.cell.mine')?.dataset.at
      return from ? { what: { from }, face: ghost(kindAt(from)) } : null
    },
    over({ from }, element) {
      const at = cellUnder(element)
      for (const cell of el.querySelectorAll('.cell')) cell.classList.toggle('drop', cell.dataset.at === at)
      el.classList.toggle('taking', !!from && !!element?.closest('.b-panel'))
    },
    drop({ kind, from }, element) {
      const at = canBuild() && cellUnder(element)
      if (at && kind) commands.take(kind, at)
      else if (at) commands.carry(from, at)
      else if (canBuild() && from && element?.closest('.b-panel')) commands.takeBack(from)
      else commands.refresh()
    },
  })

  /* ---------- fields ---------- */

  el.addEventListener('change', ({ target }) => {
    if ('name' in target.dataset) commands.rename(target.value)
    else if ('against' in target.dataset) commands.against(target.value)
  })

  /* ---------- keys ---------- */

  el.addEventListener('keydown', event => {
    event.stopPropagation() // the arena listens for arrows, space and digits
    if (event.target.matches('input, textarea, select')) return
    if (handled(event)) event.preventDefault()
  })

  function handled(event) {
    const { key, target } = event
    const side = ARROWS[key]
    const cell = target.closest('.cell')
    if (canBuild()) {
      if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'z') return (commands.undo(), true)
      if (key === 'Escape') return (focus(commands.done()), true)
      if (cell) return cellKey(event, cell.dataset.at, side)
    }
    if (side && target.matches('[role="tab"]')) return step(target, '[role="tab"]', side)
    if ((side === 'up' || side === 'down') && target.matches('.tile')) return row(target, side)
    if (side && target.matches('.tile')) return step(target, '.tile', side)
    return false
  }

  /** Moves the focus to the next of its kind. A tab opens at once. */
  function step(target, selector, side) {
    const all = [...el.querySelectorAll(selector)].filter(each => each.offsetParent)
    const by = side === 'left' || side === 'up' ? -1 : 1
    const next = all[(all.indexOf(target) + by + all.length) % all.length]
    if (next.dataset.tab) commands.open(next.dataset.tab)
    focus(next.dataset.f)
    return true
  }

  /** The nearest card of the hand in the row above or below. */
  function row(target, side) {
    const here = target.getBoundingClientRect()
    const far = tile => {
      const box = tile.getBoundingClientRect()
      const down = (box.top - here.top) * (side === 'up' ? -1 : 1)
      return down < here.height / 2 ? Infinity : down * 10 + Math.abs(box.left - here.left)
    }
    const tiles = [...el.querySelectorAll('.tile')].filter(each => each.offsetParent)
    const next = tiles.reduce((best, each) => (far(each) < far(best) ? each : best), target)
    focus(next.dataset.f)
    return true
  }

  /** Arrows walk over the board, with Shift they turn the pipe of a card, Enter goes to the cards, Delete takes back. */
  function cellKey(event, at, side) {
    if (side && event.shiftKey) commands.point(at, side)
    else if (side) focus(`cell-${neighbours(at)[side] ?? at}`)
    else if (event.key === 'Enter' || event.key === ' ') {
      commands.select(at)
      el.querySelector('.b-panel :is(.tile, [data-way])[aria-pressed="true"], .b-panel .tile')?.focus()
    } else if (event.key === 'Delete' || event.key === 'Backspace') commands.takeBack(at)
    else return false
    return true
  }

  return { dragging: () => drag.active }
}
