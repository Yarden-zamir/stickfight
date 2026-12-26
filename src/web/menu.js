// The menu of the game: a button that opens a list to choose from. It takes the place of a <select>: the button has a
// `value`, and after a choice it sends a `change` event, so whoever listens for one needs to know nothing else.
import { esc } from './rulebook/names.js'

const GAP = 6
const EDGE = 8
let last = 0
let open = null // { button, list }

/**
 * `options` are `{ value, name, about, icon, group, disabled }`: `about` is a second line, `icon` is HTML, and a new
 * `group` gets a heading. `attrs` go on the button, `face` replaces what stands on it.
 */
export function menu({ attrs = '', label, options, now, face, cls = '' }) {
  const id = `menu-${++last}`
  const chosen = options.find(({ value }) => value === now)
  const option = ({ value, name, about, icon = '', group, disabled }, i) =>
    `${group && group !== options[i - 1]?.group ? `<div class="group" role="presentation">${esc(group)}</div>` : ''}<div class="option" role="option" tabindex="-1" data-pick="${esc(value)}" aria-selected="${value === now}" ${disabled ? 'aria-disabled="true"' : ''}>${icon}<span><b>${esc(name)}</b>${about ? `<small>${esc(about)}</small>` : ''}</span></div>`
  return `<span class="menu ${cls}"><button type="button" ${attrs} value="${esc(now)}" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}" aria-label="${esc(label)}: ${esc(chosen?.name ?? '')}">${face ?? `<span class="now">${chosen?.icon ?? ''}<span>${esc(chosen?.name ?? '')}</span></span><i aria-hidden="true">▾</i>`}</button><div class="options" id="${id}" role="listbox" aria-label="${esc(label)}" popover="manual">${options.map(option).join('')}</div></span>`
}

const optionsOf = list => [...list.querySelectorAll('.option:not([aria-disabled])')]

function show(button) {
  close()
  const list = button.nextElementSibling
  list.showPopover()
  open = { button, list }
  button.setAttribute('aria-expanded', 'true')
  place(button, list)
  const start = list.querySelector('[aria-selected="true"]') ?? optionsOf(list)[0]
  start?.focus({ preventScroll: true })
  start?.scrollIntoView({ block: 'nearest' })
}

/** Under the button, or above it where there is more room. On a phone the styles make it a sheet at the bottom. */
function place(button, list) {
  const box = button.getBoundingClientRect()
  const below = innerHeight - box.bottom - GAP - EDGE
  const above = box.top - GAP - EDGE
  list.style.minWidth = `${box.width}px`
  list.style.maxHeight = ''
  const up = list.offsetHeight > below && above > below
  list.style.maxHeight = `${Math.max(120, up ? above : below)}px`
  list.style.top = `${up ? box.top - GAP - list.offsetHeight : box.bottom + GAP}px`
  list.style.left = `${Math.max(EDGE, Math.min(box.left, innerWidth - list.offsetWidth - EDGE))}px`
}

function close(back) {
  if (!open) return
  const { button, list } = open
  open = null
  button.setAttribute('aria-expanded', 'false')
  if (list.isConnected && list.matches(':popover-open')) list.hidePopover()
  if (back) button.focus({ preventScroll: true })
}

function pick(option) {
  const { button, list } = open
  const { pick: value } = option.dataset
  const changed = button.value !== value
  close(true) // first, because whoever listens may draw everything anew
  if (!changed) return
  button.value = value
  for (const each of list.querySelectorAll('.option')) each.setAttribute('aria-selected', each === option)
  const now = button.querySelector('.now')
  if (now) now.innerHTML = [...option.childNodes].map(node => node.outerHTML).join('')
  now?.querySelector('small')?.remove()
  button.setAttribute('aria-label', `${list.getAttribute('aria-label')}: ${option.querySelector('b').textContent}`)
  button.dispatchEvent(new Event('change', { bubbles: true }))
}

let typed = ''
let typedAt = 0
/** Typing the first letters goes to an option, like in every list. */
function search(key, all) {
  typed = Date.now() - typedAt > 700 ? key : typed + key
  typedAt = Date.now()
  const wanted = typed.toLowerCase()
  all.find(each => each.querySelector('b').textContent.toLowerCase().startsWith(wanted))?.focus()
}

function onKey(event) {
  const { key, target } = event
  if (!open) {
    if (!['ArrowDown', 'ArrowUp'].includes(key) || !target.closest?.('.menu > button')) return
    event.preventDefault()
    event.stopPropagation()
    return show(target.closest('button'))
  }
  if (key === 'Tab') return close(true)
  event.stopPropagation() // the board, the arena and the dialogs listen for keys too
  const all = optionsOf(open.list)
  const at = all.indexOf(document.activeElement)
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[key]
  if (to !== undefined) all[Math.max(0, Math.min(all.length - 1, to))]?.focus()
  else if (key === 'Escape') close(true)
  else if (key === 'Enter' || key === ' ') at >= 0 && pick(all[at])
  else if (key.length === 1 && !event.metaKey && !event.ctrlKey) search(key, all)
  else return
  event.preventDefault()
}

function onClick(event) {
  const option = event.target.closest?.('.options .option')
  if (option) {
    event.stopPropagation()
    return option.hasAttribute('aria-disabled') ? undefined : pick(option)
  }
  const button = event.target.closest?.('.menu > button')
  if (!button) return
  event.stopPropagation()
  if (open?.button === button) close(true)
  else show(button)
}

// The rules of the game also run in Node, where there is no page.
if (globalThis.document) {
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('click', onClick, true)
  document.addEventListener(
    'pointerdown',
    event => {
      if (open && !event.target.closest?.('.menu')) close()
    },
    true,
  )
  addEventListener('resize', () => close())
  addEventListener('scroll', event => open && !open.list.contains(event.target) && close(), {
    passive: true,
    capture: true,
  })
}
