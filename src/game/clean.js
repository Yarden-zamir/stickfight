// What strangers write, made fit to be seen.
import { sha256 } from './sha256.js'

export const HOUSE = 'House Rat'
const NAMELESS = 'Nameless'
const NAME = /^[\p{L}\p{N}_][\p{L}\p{N}_ .-]{0,22}[\p{L}\p{N}_]$/u
const NAME_LENGTH = 24
const TAUNT_LENGTH = 80
const COLORS = ['#ff4d6d', '#3ec6ff', '#7cf25a', '#c77dff', '#ff9f1c', '#2ee6c5', '#ff70d9']

const cut = (text, length) => [...text].slice(0, length).join('')

/** The rule for a new name: 2 to 24 letters, digits, spaces or _ . - that start and end with a letter, digit or _ */
export const isName = value =>
  typeof value === 'string' && NAME.test(value) && value.toLowerCase() !== HOUSE.toLowerCase()

/** A name that obeys the rule, whatever somebody wrote. */
export function cleanName(value) {
  if (typeof value !== 'string') return NAMELESS
  const allowed = value.slice(0, 200).replace(/[^\p{L}\p{N}_ .-]/gu, '')
  const name = cut(allowed.replace(/^[ .-]+/, ''), NAME_LENGTH).replace(/[ .-]+$/, '')
  return isName(name) ? name : NAMELESS
}

export const cleanTaunt = value =>
  typeof value === 'string' ? cut(value.slice(0, 400).replace(/[^\p{L}\p{N}_ '!?.,-]/gu, ''), TAUNT_LENGTH) : ''

/** Keeps any hue, but light and strong enough to read on the dark stage. Without a valid color, `seed` picks one. */
export function cleanColor(value, seed = '') {
  const valid = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
  return visible(valid ? value : COLORS[parseInt(sha256(String(seed)).slice(0, 8), 16) % COLORS.length])
}

function visible(color) {
  const rgb = [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255)
  const [r, g, b] = rgb
  const high = Math.max(...rgb)
  const low = Math.min(...rgb)
  const spread = high - low
  const light = (high + low) / 2
  let hue = 0
  let strength = 0
  if (spread) {
    strength = spread / (light <= 0.5 ? high + low : 2 - high - low)
    hue = high === r ? (g - b) / spread : high === g ? 2 + (b - r) / spread : 4 + (r - g) / spread
  }
  return fromHue(hue, Math.min(0.75, Math.max(0.55, light)), Math.max(0.55, strength))
}

/** `hue` counts sixths of the color circle. */
function fromHue(hue, light, strength) {
  const reach = strength * Math.min(light, 1 - light)
  const channel = shift => {
    const at = (((hue + shift) % 6) + 6) % 6
    const share = at < 1 ? at : at < 3 ? 1 : at < 4 ? 4 - at : 0
    return Math.round((light - reach + 2 * reach * share) * 255)
  }
  return '#' + [2, 0, -2].map(shift => channel(shift).toString(16).padStart(2, '0')).join('')
}
