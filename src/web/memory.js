// What this browser remembers after the tab is closed.

const ROOM = 20_000 // letters. A whole fight with its cards needs less

/**
 * JSON in a storage. `storage` is a function, because a browser that forbids it already throws when it is named. Such a
 * browser still plays, it only forgets when the page closes, and `onLoss` hears about it.
 */
export function createMemory(prefix, { storage = () => localStorage, onLoss = () => {} } = {}) {
  const spare = new Map()
  return {
    read(key) {
      try {
        const text = storage().getItem(prefix + key)
        if (text !== null) return JSON.parse(text)
      } catch {}
      return spare.has(key) ? structuredClone(spare.get(key)) : undefined
    },
    write(key, value) {
      spare.set(key, structuredClone(value))
      try {
        storage().setItem(prefix + key, JSON.stringify(value))
      } catch {
        // The old value would win over the new one in `read`, and the fight would stand still.
        try {
          storage().removeItem(prefix + key)
        } catch {}
        onLoss()
      }
    },
    drop(key) {
      spare.delete(key)
      try {
        storage().removeItem(prefix + key)
      } catch {}
    },
  }
}

/** Whether a fight that starts now would still be there on the next page. */
export function hasRoom(storage = () => localStorage) {
  const key = 'cheese:room'
  try {
    storage().setItem(key, '.'.repeat(ROOM))
    storage().removeItem(key)
    return true
  } catch {
    return false
  }
}
