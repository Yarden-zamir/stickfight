// The site in memory: the same answers as /_kitshn/data/moves, with a clock and faults that a test controls.
import { DatabaseSync } from 'node:sqlite'
import { createLedger, RECENT_SQL } from '../../src/game/ledger.js'

export const ORIGIN = 'https://cheese.test'

export function memoryStore(entries = new Map()) {
  return {
    entries,
    get: async key => structuredClone(entries.get(key)),
    set: async (key, value) => void entries.set(key, structuredClone(value)),
    delete: async key => void entries.delete(key),
  }
}

export function createSite() {
  const site = {
    time: 1_800_000_000_000,
    rows: [],
    /** Called with every request. It may throw instead of an answer, before or after the row is stored. */
    before: async () => {},
    after: async () => {},
    /** Called when a list was read, before its answer arrives. */
    read: async () => {},
    append(data) {
      site.time++
      const row = { id: `row${site.rows.length}`, createdAt: site.time, data: JSON.parse(JSON.stringify(data)) }
      site.rows.push(row)
      return row
    },
    moves: (match, kind) => site.rows.filter(row => row.data.match === match && row.data.kind === kind),
    ledger: (pause = async () => {}) => createLedger({ origin: ORIGIN, fetch, pause }),
  }

  const answer = (body, status = 200, headers = {}) =>
    new Response(JSON.stringify(body), { status, headers: { Date: new Date(site.time).toUTCString(), ...headers } })

  function list(query) {
    const where = Object.entries(JSON.parse(query.get('where')))
    const from = Number(query.get('cursor') ?? 0)
    const limit = Number(query.get('limit'))
    const found = site.rows.filter(({ data }) => where.every(([key, value]) => data[key] === value))
    if (query.get('dir') === 'desc') found.reverse()
    return { rows: found.slice(from, from + limit), cursor: found.length > from + limit ? `${from + limit}` : null }
  }

  async function fetch(url, { method = 'GET', headers = {}, body } = {}) {
    const { pathname, searchParams } = new URL(url)
    const request = { method, pathname, query: searchParams, data: body && JSON.parse(body) }
    const refused = await site.before(request)
    if (refused) return refused
    if (method === 'POST') {
      if (headers['X-Kitshn-Requested'] !== '1' || headers.Origin !== ORIGIN)
        return answer({ error: { message: 'no' } }, 403)
      const row = site.append(request.data)
      await site.after(request)
      return answer(row, 201)
    }
    const found = answer(
      pathname.includes('/query/') ? { rows: recent(site.rows), truncated: false } : list(searchParams),
    )
    await site.read(request)
    return found
  }
  site.fetch = fetch
  site.answer = answer
  return site
}

export function recent(rows) {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE rows (collection TEXT, id TEXT, data_json TEXT, created_at INTEGER)')
  // As on the site. It also refuses JSON that SQLite cannot read.
  db.exec("CREATE INDEX by_match ON rows (collection, json_extract(data_json, '$.match'), id)")
  const insert = db.prepare("INSERT INTO rows VALUES ('moves', ?, ?, ?)")
  db.exec('BEGIN')
  for (const { id, data, createdAt } of rows)
    insert.run(id, typeof data === 'string' ? data : JSON.stringify(data), createdAt)
  db.exec('COMMIT')
  return db.prepare(RECENT_SQL).all()
}
