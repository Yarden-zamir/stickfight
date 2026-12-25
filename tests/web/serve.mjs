// Serves the page straight from src/, with the public collection in memory: enough to play whole matches in a browser
// without a build and without the network.   node tests/web/serve.mjs 8791
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promptText } from '../../src/agent/docs.js'
import { rules } from '../../src/engine/index.js'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain',
}
const HEADERS = { 'Cache-Control': 'no-store' }

export async function serve({ port = 0, overlay = {} } = {}) {
  const rows = []
  const json = (response, status, body) =>
    response.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json' }).end(JSON.stringify(body))
  const file = async (response, path) => {
    const content = await readFile(path) // first, so that a missing file is still a 404
    const type = TYPES[extname(path)] ?? 'application/octet-stream'
    response.writeHead(200, { ...HEADERS, 'Content-Type': `${type}; charset=utf-8` }).end(content)
  }

  async function handle(request, response) {
    const url = new URL(request.url, `http://${request.headers.host}`)
    const path = normalize(decodeURIComponent(url.pathname))
    if (path === '/_kitshn/query/recent') return json(response, 200, { rows: recent(rows) })
    if (path === '/_kitshn/data/moves') {
      if (request.method === 'GET') return json(response, 200, page(rows, url.searchParams))
      if (request.headers['x-kitshn-requested'] !== '1' || request.headers.origin !== url.origin)
        return json(response, 403, { error: { message: 'not from this site' } })
      let body = ''
      for await (const chunk of request) body += chunk
      const row = {
        id: randomUUID(),
        createdAt: Math.max(Date.now(), (rows.at(-1)?.createdAt ?? 0) + 1),
        data: JSON.parse(body),
      }
      rows.push(row)
      return json(response, 201, row)
    }
    if (overlay[path]) return file(response, overlay[path])
    if (path === '/prompt.txt')
      return response
        .writeHead(200, { ...HEADERS, 'Content-Type': TYPES['.txt'] })
        .end(promptText(await readFile(join(ROOT, 'src/agent/prompt.txt'), 'utf8'), url.origin))
    if (path === `/rules/${rules().version}.json`) return json(response, 200, rules())
    if (path.startsWith('/matches/')) return file(response, join(ROOT, 'archive', path.slice(9)))
    if (/^\/(engine|game)\//.test(path)) return file(response, join(ROOT, 'src', path))
    if (path === '/' || path.startsWith('/m/')) return file(response, join(ROOT, 'src/web/index.html'))
    return file(response, join(ROOT, 'src/web', path))
  }

  const server = createServer((request, response) =>
    handle(request, response).catch(error =>
      json(response, error.code === 'ENOENT' ? 404 : 500, { error: { message: String(error.message) } }),
    ),
  )
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve))
  return { origin: `http://127.0.0.1:${server.address().port}`, rows, close: () => server.close() }
}

function page(rows, query) {
  const where = Object.entries(JSON.parse(query.get('where') ?? '{}'))
  const found = rows.filter(({ data }) => where.every(([key, value]) => data[key] === value))
  if (query.get('dir') !== 'asc') found.reverse()
  const from = Number(query.get('cursor') ?? 0)
  const to = from + Number(query.get('limit') ?? 50)
  return { rows: found.slice(from, to), cursor: to < found.length ? String(to) : null }
}

/** The rows of the latest matches, whole matches together, newest first. */
function recent(rows) {
  const groups = [...Map.groupBy(rows, row => row.data.match).values()].reverse()
  return groups
    .flat()
    .slice(0, 500)
    .map(({ id, createdAt, data }) => ({ id, created_at: createdAt, data_json: JSON.stringify(data) }))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { origin } = await serve({
    port: Number(process.argv[2]) || 8791,
    overlay: JSON.parse(process.env.OVERLAY ?? '{}'),
  })
  console.log(origin)
}
