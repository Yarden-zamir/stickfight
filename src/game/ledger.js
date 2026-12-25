// The public, append-only list of all moves: a collection of the site.
import { WAIT, isOpen } from './protocol.js'

const COLLECTION = '/_kitshn/data/moves'
const PAGE = 200
const TRIES = 6
const TIMEOUT = 15_000

/**
 * The named query `recent`: whole matches, newest first, as many as fit in 500 rows. The recipe imports it.
 * It looks at the last 2000 rows and at no more than 60 rows of a match (an honest one has 20 to 26), so that a stranger
 * who floods one match does not push out the others. json_valid is 0 for JSON that is nested too deep for SQLite.
 */
export const RECENT_SQL = `
WITH tail AS (
  SELECT id, data_json, created_at, CASE WHEN json_valid(data_json) THEN json_extract(data_json, '$.match') END AS match
  FROM rows WHERE collection = 'moves' ORDER BY created_at DESC LIMIT 2000
), placed AS (
  SELECT *, MIN(created_at) OVER (PARTITION BY match) AS started,
    ROW_NUMBER() OVER (PARTITION BY match ORDER BY created_at) AS place
  FROM tail WHERE typeof(match) = 'text' AND length(match) = 16
), counted AS (
  SELECT *, COUNT(*) OVER (ORDER BY started DESC) AS total FROM placed WHERE place <= 60
)
SELECT id, data_json, created_at FROM counted WHERE total <= 500 ORDER BY started DESC, created_at`.trim()

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/** The answer of the site was a refusal. `status` is the HTTP status. */
export class LedgerError extends Error {
  name = 'LedgerError'
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export function createLedger({ origin, fetch = globalThis.fetch, pause = sleep }) {
  const clock = createClock()

  async function request(path, options = {}) {
    const sent = Date.now()
    const answer = await fetch(new URL(path, origin).href, {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT),
      ...options,
    })
    const date = Date.parse(answer.headers.get('Date') ?? '')
    if (date) clock.learn(date, date + 999, sent, Date.now())
    if (answer.ok) return answer.json()
    const text = await answer.text().catch(() => '')
    const error = new LedgerError(message(text) ?? `the site answered ${answer.status}`, answer.status)
    error.wait = Number(answer.headers.get('Retry-After')) * 1000 || 0
    throw error
  }

  /** Repeats a request that got no answer or was told to come back. A move that arrives twice counts once. */
  async function persist(send) {
    for (let failed = 1; ; failed++) {
      try {
        return await send()
      } catch (error) {
        const temporary = !error.status || error.status === 429 || error.status >= 500
        if (!temporary || failed === TRIES) throw error
        await pause(Math.max(error.wait ?? 0, 250 * 2 ** failed * (0.5 + Math.random() / 2)))
      }
    }
  }

  /** Pages of rows for which these fields are equal. */
  async function* pages(where, dir) {
    let cursor = null
    do {
      const query = new URLSearchParams({ where: JSON.stringify(where), sort: 'createdAt', dir, limit: PAGE })
      if (cursor) query.set('cursor', cursor)
      const page = await persist(() => request(`${COLLECTION}?${query}`))
      yield page.rows.map(toRow)
      cursor = page.cursor
    } while (cursor)
  }

  return {
    now: clock.now,

    async post(data) {
      let sent
      const row = await persist(() => {
        sent = Date.now()
        return request(COLLECTION, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Kitshn-Requested': '1', Origin: new URL(origin).origin },
          body: JSON.stringify(data),
        })
      })
      clock.learn(row.createdAt, row.createdAt, sent, Date.now())
      return toRow(row)
    },

    async match(id) {
      const rows = []
      for await (const page of pages({ match: id }, 'asc')) rows.push(...page)
      return rows
    },

    async recent() {
      const { rows } = await persist(() => request('/_kitshn/query/recent'))
      const matches = new Map()
      for (const { id, created_at: createdAt, data_json: json } of rows) {
        const row = { id, createdAt, data: JSON.parse(json) }
        const { match } = row.data
        if (!matches.has(match)) matches.set(match, { match, rows: [] })
        matches.get(match).rows.push(row)
      }
      return [...matches.values()]
    },

    async opens(room) {
      const found = []
      for await (const page of pages({ kind: 'open', room }, 'desc')) {
        const fresh = page.filter(row => row.createdAt > clock.now() - WAIT)
        found.push(...fresh.filter(isOpen))
        if (fresh.length < page.length) break
      }
      return found.reverse()
    },
  }
}

const toRow = ({ id, createdAt, data }) => ({ id, createdAt, data })

function message(text) {
  try {
    return JSON.parse(text).error.message
  } catch {
    return null
  }
}

/**
 * The time of the site. Every answer says that some site time lay between two local times, which leaves a range for the
 * difference of the clocks. The ranges of many answers narrow it down.
 */
export function createClock(local = Date.now) {
  let low = -Infinity
  let high = Infinity
  return {
    learn(from, to, sent, received) {
      const range = [from - received, to - sent]
      const known = low <= range[1] && range[0] <= high // if not, somebody has set the local clock
      low = known ? Math.max(low, range[0]) : range[0]
      high = known ? Math.min(high, range[1]) : range[1]
    },
    now: () => Math.round(local() + (Number.isFinite(low) ? (low + high) / 2 : 0)),
  }
}
