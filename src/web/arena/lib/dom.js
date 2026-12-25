import { esc } from '../../rules.js'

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

/** The big line in the middle of the picture. Without a text it goes away. */
export const message = (a, b = '') => put('msg', a ? `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}` : '')

/** Phones: the fight in the middle, each board on its fighter's side. */
export const phone = matchMedia('(max-width:800px),(max-height:500px) and (pointer:coarse)')
