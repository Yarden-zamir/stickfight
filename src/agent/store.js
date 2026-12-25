// Files that remember a fighter between two commands: its keys, and the salt of cards that are sealed but not shown yet.
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** The `store` that src/game asks for. Written in one step, so a killed process never leaves half a file. */
export function fileStore(dir) {
  const file = key => join(dir, encodeURIComponent(key) + '.json')
  return {
    async get(key) {
      try {
        return JSON.parse(await readFile(file(key), 'utf8'))
      } catch (error) {
        if (error.code === 'ENOENT') return undefined
        throw error
      }
    },
    async set(key, value) {
      await mkdir(dir, { recursive: true, mode: 0o700 })
      const draft = `${file(key)}.${process.pid}.tmp`
      await writeFile(draft, JSON.stringify(value), { mode: 0o600 })
      await rename(draft, file(key))
    },
    async delete(key) {
      await rm(file(key), { force: true })
    },
  }
}

/** The folder of a fighter, and what `--as` calls it: "Gouda Vibes" plays as gouda-vibes. */
export const slug = name =>
  String(name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'fighter'

export async function fighters(dir) {
  const found = await readdir(dir, { withFileTypes: true }).catch(() => [])
  return found.filter(f => f.isDirectory()).map(f => f.name)
}
