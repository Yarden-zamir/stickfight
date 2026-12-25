// One text for one value, and the limits of what is worth reading at all.
const MAX_DEPTH = 16 // honest moves are 5 deep. Deeper ones could exhaust the stack of some readers and not of others
const MAX_SIZE = 8192 // the site takes no longer moves

/** JSON with sorted keys and no spaces, so that everybody signs and hashes the same text. */
export function canon(value, depth = 0) {
  if (depth > MAX_DEPTH) throw new RangeError('too deep')
  if (Array.isArray(value)) return `[${value.map(item => canon(item ?? null, depth + 1)).join()}]`
  if (typeof value !== 'object' || value === null) return JSON.stringify(value)
  const keys = Object.keys(value).filter(key => value[key] !== undefined)
  return `{${keys
    .sort()
    .map(key => `${JSON.stringify(key)}:${canon(value[key], depth + 1)}`)
    .join()}}`
}

/**
 * Whether a JSON value is neither too deep nor too big. It uses no recursion and stops at the limit, so it is safe for
 * anything. Everything from a stranger passes here before other code looks inside.
 */
export function isSmall(value) {
  const open = [[value, 0]]
  let size = 0
  while (open.length) {
    const [item, depth] = open.pop()
    if (depth > MAX_DEPTH) return false
    size += typeof item === 'string' ? item.length + 1 : 1
    if (typeof item === 'object' && item !== null) {
      const keys = Object.keys(item)
      if (size + keys.length > MAX_SIZE) return false
      for (const key of keys) {
        if (!Array.isArray(item)) size += key.length
        open.push([item[key], depth + 1])
      }
    }
    if (size > MAX_SIZE) return false
  }
  return true
}
