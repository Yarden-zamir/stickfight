// What strangers write, made fit to be seen.
import { sha256 } from './sha256.js'

export const HOUSE = 'House Rat'
const NAMELESS = 'Nameless'
const NAME = /^[\p{L}\p{N}_][\p{L}\p{N}_ .-]{0,22}[\p{L}\p{N}_]$/u
const NAME_LENGTH = 24
export const MAX_TAUNT = 80
const NUMBERS = [' II', ' III'] // for the second player. Two, because the first one may be called like the first
const COLORS = ['#ff4d6d', '#3ec6ff', '#7cf25a', '#c77dff', '#ff9f1c', '#2ee6c5', '#ff70d9']

const cut = (text, length) => [...text].slice(0, length).join('')

/** Drops `unwanted` characters and those that nobody can see, and leaves single spaces. */
const tidy = (text, unwanted) =>
  text
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(unwanted, '')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/ +/g, ' ')
    .trim()

const tidyName = text => tidy(text, /[^\p{L}\p{N}_ .-]/gu)
const tidyWords = text => tidy(text, /[^\p{L}\p{N}_ '!?.,-]/gu)

// Letters and digits that look like a Latin letter: Cyrillic, Greek, Armenian, Coptic, Cherokee, Lisu, small capitals.
// Capitals are listed where they look like another letter than their small form. The list is long, but not complete.
const LOOKALIKES = {
  a: 'аαⲁꭺꓮᴀɑ4',
  b: 'вьβⲃᏼꮟꓐʙ8',
  c: 'сϲⲥꮯꓚᴄ',
  d: 'ԁꭰꮷꓓꓒᴅ',
  e: 'еєзεⲉꭼꓰᴇəǝɛ3',
  f: 'ϝꓝғ',
  g: 'ցꮐᏻꓖɡɢ9',
  h: 'нһΗհⲏꮋꓧʜ',
  i: 'іιⲓꭵꮖꓲıɩɪlӏǀʟ1ⳑꮮꓡ',
  j: 'јյꭻꓙᴊȷ',
  k: 'кκⲕꮶꓗᴋ',
  m: 'мΜⲙꮇꓟᴍ',
  n: 'пΝηոⲛꓠɴ',
  o: 'оοσօⲟꓳᴏ0',
  p: 'рρⲣꮲꓑᴘ',
  q: 'ԛզ',
  r: 'гꭱꮢꓣʀ',
  s: 'ѕꮥꮪꓢꜱ5',
  t: 'тτⲧꭲꓔᴛ7',
  u: 'υսμꓴᴜʋ',
  v: 'ѵνꮩꓦᴠ',
  w: 'ԝωꮃꮤꓪᴡ',
  x: 'хχⲭꓫ',
  y: 'уΥүⲩꭹꮍꓬʏ',
  z: 'ζⲍꮓꓜᴢ2',
}
const PLAIN = new Map(Object.entries(LOOKALIKES).flatMap(([plain, others]) => [...others].map(char => [char, plain])))

/** What a name looks like at a glance: no case, no accents, no spaces, no look-alikes. */
const glance = name =>
  Array.from(name.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, ''), char => {
    const small = char.toLowerCase()
    return PLAIN.get(char) ?? PLAIN.get(small) ?? small
  }).join('')

/** The house, alone or with a number behind it. */
const isHouse = name =>
  [name, name.replace(/[ ._-]*(\p{N}+|[ivx]+)$/iu, '')].some(part => /^houserati*$/.test(glance(part)))

/** The rule for a new name: 2 to 24 letters, digits, single spaces or _ . - that start and end with a letter, digit or _ */
export const isName = value =>
  typeof value === 'string' && NAME.test(value) && tidyName(value) === value && !isHouse(value)

/** A name that obeys the rule, whatever somebody wrote. */
export function cleanName(value) {
  if (typeof value !== 'string') return NAMELESS
  const start = tidyName(value.slice(0, 200)).replace(/^[ .-]+/, '')
  const name = cut(start, NAME_LENGTH).replace(/[ .-]+$/, '')
  return isName(name) ? name : NAMELESS
}

/** The name of the second player of a match. Who has the same name as the first, or one that looks like it, gets a number. */
export function nameBeside(first, value) {
  const name = cleanName(value)
  if (glance(name) !== glance(first)) return name
  const numbered = NUMBERS.map(number => cut(name, NAME_LENGTH - number.length).replace(/[ .-]+$/, '') + number)
  return numbered.find(other => glance(other) !== glance(first))
}

export const cleanTaunt = value =>
  typeof value === 'string' ? cut(tidyWords(value.slice(0, 400)), MAX_TAUNT).trim() : ''

/** The engine checks a card. This only takes invisible characters out of its name. */
export function tidyCard(card) {
  if (!card.name) return card
  const { name, ...nameless } = card
  const tidied = tidyWords(name)
  return tidied ? { ...card, name: tidied } : nameless
}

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
