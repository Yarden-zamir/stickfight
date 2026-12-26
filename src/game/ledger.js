// The public, append-only list of all moves: a collection of the site.
import { WAIT, isMatchId, isOpen, verify } from './protocol.js'

const COLLECTION = '/_kitshn/data/moves'
const PAGE = 200
const TRIES = 6
const TIMEOUT = 15_000
const PATIENCE = 120_000 // the limit of the site counts per minute. Who asks for much more does not want us

const FEW = 10 // rows to ask for when most of a match is known
const KNOWN = 30 // matches whose rows are kept
const OPEN_PAGES = 3
const OPENS = 60 // open matches that a player gets to see, the newest ones

/**
 * The named queries: the matches that began last, newest first, as many as fit in 500 rows. The recipe imports them.
 * Every match comes whole or not at all: a list that misses rows could show a wrong winner. One with more than 60 rows
 * is left out, because an honest match has 20 to 26. All matches of the ledger are weighed, and only ids that a match
 * can have. So an empty answer means that there is nothing more, whatever strangers have posted. The grouping uses the
 * site's index on `match`, which also refuses JSON that is too deep for SQLite.
 */
const latestSql = where =>
  `
WITH sized AS (
  SELECT json_extract(data_json, '$.match') AS match, COUNT(*) AS size, MIN(created_at) AS started
  FROM rows WHERE collection = 'moves' GROUP BY json_extract(data_json, '$.match')
), chosen AS (
  SELECT match, started, SUM(size) OVER (ORDER BY started DESC) AS total
  FROM sized
  WHERE size <= 60 AND typeof(match) = 'text' AND length(match) = 16 AND match NOT GLOB '*[^0-9a-f]*' ${where}
)
SELECT rows.id, rows.data_json, rows.created_at
FROM chosen JOIN rows ON rows.collection = 'moves' AND json_extract(rows.data_json, '$.match') = chosen.match
WHERE chosen.total <= 500 ORDER BY chosen.started DESC, rows.created_at`.trim()
export const RECENT_SQL = latestSql('')
/** The page after that: the same for matches whose first row came before `before`, a time of the site. */
export const OLDER_SQL = latestSql('AND started < CAST(:before AS INTEGER)')

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/** The answer of the site was a refusal. `status` is the HTTP status. */
export class LedgerError extends Error {
  name = 'LedgerError'
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

/** The site that moves are signed for. The build knows it, also when the page is opened under another address. */
const builtFor = origin => (typeof __SITE__ === 'undefined' ? new URL(origin).origin : __SITE__)

/** `origin` is where to ask, `site` what the moves are signed for. */
export function createLedger({ origin, site = builtFor(origin), fetch = globalThis.fetch, pause = sleep }) {
  const clock = createClock()
  const known = new Map() // match id -> all rows seen so far, oldest first. Rows never change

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

  /**
   * Repeats a request that got no answer or was told to come back. A move that arrives twice counts once. After the
   * site time `until` it is not sent any more.
   */
  async function persist(send, until = Infinity) {
    for (let failed = 1; ; failed++) {
      if (clock.now() >= until) throw tooLate()
      try {
        return await send()
      } catch (error) {
        const temporary = !error.status || error.status === 429 || error.status >= 500
        if (!temporary || failed === TRIES || error.wait > PATIENCE) throw error
        const wait = Math.max(error.wait ?? 0, 250 * 2 ** failed * (0.5 + Math.random() / 2))
        if (clock.now() + wait >= until) throw tooLate()
        await pause(wait)
      }
    }
  }

  /** Pages of rows for which these fields are equal, newest first. */
  async function* pages(where, first = PAGE) {
    let cursor = null
    let limit = first
    do {
      const query = new URLSearchParams({ where: JSON.stringify(where), sort: 'createdAt', dir: 'desc', limit })
      if (cursor) query.set('cursor', cursor)
      const page = await persist(() => request(`${COLLECTION}?${query}`))
      yield page.rows.map(toRow)
      cursor = page.cursor
      limit = Math.min(PAGE, 2 * limit)
    } while (cursor)
  }

  /** What a named query knows, by match. */
  async function list(query) {
    const { rows } = await persist(() => request(`/_kitshn/query/${query}`))
    const matches = new Map()
    for (const { id, created_at: createdAt, data_json: json } of rows) {
      const row = { id, createdAt, data: JSON.parse(json) }
      const { match } = row.data
      if (!isMatchId(match)) continue
      if (!matches.has(match)) matches.set(match, { match, rows: [] })
      matches.get(match).rows.push(row)
    }
    return [...matches.values()]
  }

  return {
    site,
    now: clock.now,
    earliest: clock.earliest,

    async post(data, { until } = {}) {
      let sent
      const row = await persist(() => {
        sent = Date.now()
        return request(COLLECTION, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Kitshn-Requested': '1', Origin: new URL(origin).origin },
          body: JSON.stringify(data),
        })
      }, until)
      clock.learn(row.createdAt, row.createdAt, sent, Date.now())
      return toRow(row)
    },

    async match(id) {
      const old = known.get(id) ?? []
      const last = old.at(-1)
      const fresh = []
      let met = false
      for await (const page of pages({ match: id }, last ? FEW : PAGE)) {
        const at = page.findIndex(row => row.id === last?.id)
        met = at >= 0
        fresh.push(...(met ? page.slice(0, at) : page))
        if (met) break
      }
      const rows = [...(met ? old : []), ...fresh.reverse()]
      known.delete(id)
      known.set(id, rows)
      if (known.size > KNOWN) known.delete(known.keys().next().value)
      return [...rows]
    },

    recent: () => list('recent'),
    /** Matches that began before this time of the site. */
    older: before => list(`older?before=${Number(before)}`),

    /** Only what is `wanted` counts, so nobody can fill the places with matches that this player could never join. */
    async opens(room, wanted = () => true) {
      const found = new Map() // by match, because a copy of an `open` is worth nothing
      let pagesLeft = OPEN_PAGES
      for await (const page of pages({ kind: 'open', room })) {
        const fresh = page.filter(row => row.createdAt > clock.now() - WAIT)
        for (const row of fresh) {
          if (found.size === OPENS) break
          if (isOpen(row) && !found.has(row.data.match) && wanted(row.data) && (await verify([row], site)).length)
            found.set(row.data.match, row)
        }
        if (fresh.length < page.length || found.size === OPENS || !--pagesLeft) break
      }
      return [...found.values()]
    },
  }
}

const tooLate = () => Object.assign(new LedgerError('too late to send this'), { code: 'late' })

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
      const range = [from - received, to - Math.min(sent, received)] // somebody may set the local clock in between
      const known = low <= range[1] && range[0] <= high // if not, somebody has set the local clock
      low = known ? Math.max(low, range[0]) : range[0]
      high = known ? Math.min(high, range[1]) : range[1]
    },
    now: () => Math.round(local() + (Number.isFinite(low) ? (low + high) / 2 : 0)),
    /** The time that the site had passed for sure when the local clock said this. */
    earliest: then => Math.floor(then + (Number.isFinite(low) ? low : 0)),
  }
}
