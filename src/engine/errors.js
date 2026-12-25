/** The cards break a rule. The message is written for the player. */
export class BadCard extends Error {
  name = 'BadCard'
}

const ESCAPES = { '\\': '\\\\', '\n': '\\n', '\r': '\\r', '\t': '\\t' }

/** Something a player wrote, as text. It may be any JSON value, or missing. */
export const asText = value => (typeof value === 'string' ? value : (JSON.stringify(value) ?? 'nothing'))

/** The first characters of a text. Never cuts a character in half. */
export const cut = (text, length) => [...text.slice(0, 2 * length)].slice(0, length).join('')

/** Something a player wrote, in quotes for a message. */
export function quote(value, length = Infinity) {
  const text = cut(asText(value), length).replace(/[\\\n\r\t]/g, char => ESCAPES[char])
  if (!text.includes("'")) return `'${text}'`
  return text.includes('"') ? `'${text.replaceAll("'", "\\'")}'` : `"${text}"`
}
