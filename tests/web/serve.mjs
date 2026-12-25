// Builds the site into a folder of its own and serves it with the public collection in memory: enough to play whole
// matches in a browser without the network.   node tests/web/serve.mjs 8791
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildSite } from '../../tools/build.mjs'
import { startSite } from '../site.js'

export async function serve({ port = 0 } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'cheese-site-'))
  const { origin, rows, close } = await startSite({ port, dir }) // first, because the build needs the address
  await buildSite({ site: origin, out: dir })
  return {
    origin,
    rows,
    async close() {
      close()
      await rm(dir, { recursive: true, force: true })
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { origin, close } = await serve({ port: Number(process.argv[2]) || 8791 })
  console.log(origin)
  process.once('SIGINT', () => close().then(() => process.exit()))
}
