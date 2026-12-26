// The site for tests: the public collection in memory, with the answers and refusals of the real one. `createSite` is
// reached through its own `fetch`, with a clock and faults that a test controls. `startSite` is a real server.
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { OLDER_SQL, RECENT_SQL, createLedger } from '../src/game/ledger.js'

const MOVES = '/_kitshn/data/moves'
const RECENT = '/_kitshn/query/recent'
const OLDER = '/_kitshn/query/older'

/** The collection `moves` and its query. `clock` gives the time of a new row, which is always later than the last one. */
function createCollection(clock) {
  const rows = []

  function append(data) {
    const createdAt = Math.max(clock(), (rows.at(-1)?.createdAt ?? 0) + 1)
    const row = { id: randomUUID(), createdAt, data: JSON.parse(JSON.stringify(data)) }
    rows.push(row)
    return row
  }

  function list(query) {
    const where = Object.entries(JSON.parse(query.get('where') ?? '{}'))
    const found = rows.filter(({ data }) => where.every(([key, value]) => data[key] === value))
    if (query.get('dir') !== 'asc') found.reverse()
    const from = Number(query.get('cursor') ?? 0)
    const to = from + Number(query.get('limit') ?? 50)
    return { rows: found.slice(from, to), cursor: to < found.length ? String(to) : null }
  }

  /** `[status, body]` for a request, or null for an address that is not here. `headers` have lower-case names. */
  function answer({ method, url, headers, body }) {
    if (url.pathname === RECENT) return [200, { rows: query(rows, RECENT_SQL), truncated: false }]
    if (url.pathname === OLDER)
      return [200, { rows: query(rows, OLDER_SQL, { before: url.searchParams.get('before') }), truncated: false }]
    if (url.pathname !== MOVES) return null
    if (method === 'GET') return [200, list(url.searchParams)]
    if (headers['x-kitshn-requested'] !== '1' || headers.origin !== url.origin)
      return [403, { error: { message: 'not from this site' } }]
    return [201, append(JSON.parse(body))]
  }
  return { rows, append, answer }
}

/** Runs the real query on a real SQLite. */
function query(rows, sql, params = {}) {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE rows (collection TEXT, id TEXT, data_json TEXT, created_at INTEGER)')
  db.exec("CREATE INDEX by_match ON rows (collection, json_extract(data_json, '$.match'), id)") // as on the site
  const insert = db.prepare("INSERT INTO rows VALUES ('moves', ?, ?, ?)")
  db.exec('BEGIN')
  for (const { id, data, createdAt } of rows) insert.run(id, JSON.stringify(data), createdAt)
  db.exec('COMMIT')
  const found = db.prepare(sql).all(params)
  db.close()
  return found
}

export function memoryStore(entries = new Map()) {
  return {
    entries,
    get: async key => structuredClone(entries.get(key)),
    set: async (key, value) => void entries.set(key, structuredClone(value)),
    delete: async key => void entries.delete(key),
  }
}

export const ORIGIN = 'https://cheese.test'

export function createSite({ origin = ORIGIN } = {}) {
  const { rows, append, answer } = createCollection(() => ++site.time)
  const reply = (body, status = 200, headers = {}) =>
    new Response(JSON.stringify(body), { status, headers: { Date: new Date(site.time).toUTCString(), ...headers } })

  const site = {
    time: 1_800_000_000_000,
    rows,
    append,
    answer: reply,
    /** Called with every request. It may throw instead of an answer, before or after the row is stored. */
    before: async () => {},
    after: async () => {},
    /** Called when a list was read, before its answer arrives. */
    read: async () => {},
    moves: (match, kind) => rows.filter(row => row.data.match === match && row.data.kind === kind),
    ledger: (pause = async () => {}) => createLedger({ origin, fetch: site.fetch, pause }),

    async fetch(address, { method = 'GET', headers = {}, body } = {}) {
      const url = new URL(address)
      const request = { method, query: url.searchParams, data: body && JSON.parse(body) }
      const refused = await site.before(request)
      if (refused) return refused
      const names = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]))
      const [status, found] = answer({ method, url, headers: names, body })
      const response = reply(found, status)
      await (method === 'GET' ? site.read(request) : site.after(request))
      return response
    },
  }
  return site
}

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain',
}

/** `files` maps an address to JSON. Everything else comes from the folder `dir`, as the recipe says with `spa`. */
export async function startSite({ port = 0, dir } = {}) {
  const { rows, answer } = createCollection(Date.now)
  const files = new Map() // see below, once the address is known

  async function respond(request) {
    const url = new URL(request.url, `http://${request.headers.host}`)
    let body = ''
    for await (const chunk of request) body += chunk
    const found = answer({ method: request.method, url, headers: request.headers, body })
    if (found) return found
    if (files.has(url.pathname)) return [200, files.get(url.pathname)]
    if (dir) return [200, ...(await fromFolder(dir, url.pathname, isNavigation(request)))]
    return [404, { error: { message: 'no such path' } }]
  }

  const server = createServer(async (request, response) => {
    const [status, body, type] = await respond(request).catch(error => [
      ['ENOENT', 'EISDIR'].includes(error.code) ? 404 : 500,
      { error: { message: error.message } },
    ])
    response
      .writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': type ?? TYPES['.json'] })
      .end(type ? body : JSON.stringify(body))
  })
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  if (!dir) files.set('/site.json', { site: origin }) // the build makes it otherwise
  return { origin, rows, files, close: () => server.close() }
}

/** Somebody opens an address. Scripts, also `fetch`, say that they do something else, and get a 404 for a missing file. */
const isNavigation = ({ method, headers }) =>
  method === 'GET' &&
  (headers['sec-fetch-mode'] ?? 'navigate') === 'navigate' &&
  !!headers.accept?.includes('text/html')

/** A file and its type. An address that is no file is a route of the page. */
async function fromFolder(dir, pathname, navigation) {
  const read = async path => [await readFile(join(dir, path)), TYPES[extname(path)] ?? 'application/octet-stream']
  const path = pathname === '/' ? '/index.html' : normalize(decodeURIComponent(pathname))
  return read(path).catch(error => {
    if (navigation && ['ENOENT', 'EISDIR'].includes(error.code)) return read('/index.html')
    throw error
  })
}
