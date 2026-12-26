import { esc } from '../../rulebook/index.js'

/** The elements of the page are found by id. index.html has them all. */
export const $ = s => document.getElementById(s)
export { esc }

/** Remembers a setting, or reads it without a value. Storage can be blocked. */
export const keep = (k, v) => {
  try {
    return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v)
  } catch {
    return null
  }
}

/** Replaces the content only when it changed, so that hover cards and animations survive. */
export const put = (id, h) => {
  const el = $(id)
  if (el.dataset.h !== h) {
    el.dataset.h = h
    el.innerHTML = h
  }
}

/** Writes a text only when it changed: every write makes the browser lay out the page again. */
export const write = (el, text) => {
  if (el.textContent !== String(text)) el.textContent = text
}

/** Where parts of the picture are, as { x, y, w, h } around their middle. */
export function boxesIn(frame, selector) {
  const { x: left, y: top } = frame.getBoundingClientRect()
  const [dx, dy] = [left + frame.clientLeft, top + frame.clientTop] // everything is placed from inside the border
  return [...frame.querySelectorAll(selector)]
    .map(el => el.getBoundingClientRect())
    .filter(({ width }) => width)
    .map(({ x, y, width: w, height: h }) => ({ x: x - dx + w / 2, y: y - dy + h / 2, w, h }))
}

/** The big line in the middle of the picture. Without a text it goes away. */
export const message = (a, b = '') => put('msg', a ? `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}` : '')

/** Phones: the fight in the middle, each board on its fighter's side. */
export const phone = matchMedia('(max-width:800px),(max-height:500px) and (pointer:coarse)')
