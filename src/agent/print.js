const INDENT = '  '
const WIDTH = 100

/** JSON with one line for every card, beat and fact. Lists never take more than a line per item. */
export function print(value, indent = '') {
  const flat = JSON.stringify(value)
  if (flat === undefined || value === null || typeof value !== 'object' || flat.length <= WIDTH) return flat
  const inner = indent + INDENT
  const items = Array.isArray(value)
    ? value.map(item => JSON.stringify(item))
    : Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => `${JSON.stringify(key)}: ${print(item, inner)}`)
  const [open, close] = Array.isArray(value) ? '[]' : '{}'
  return `${open}\n${items.map(item => inner + item).join(',\n')}\n${indent}${close}`
}
