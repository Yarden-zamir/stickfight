// Moves finished matches out of the ledger, which holds 10,000 rows, into archive/, which outlives changes of the rules.
//
//   node tools/archive.mjs                      write finished matches to archive/ and print what else to do
//   node tools/archive.mjs --delete --card ID   delete the rows of matches whose file is already live on the site
//
// Run it, commit and deploy, then run it with --delete. A row is only deleted once the site serves the frozen match.
//
// What is archived stays as it is. The id of a match is public and its rows are gone, so anybody can post a new match
// under it: the tool never writes over a file, and rows under an id that the site already serves are rubbish.
import { execFile } from 'node:child_process'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { SITE } from './site.mjs'

export const ARCHIVE = fileURLToPath(new URL('../archive/', import.meta.url))
const ABANDONED = 60 * 60 * 1000 // rows without a valid match are rubbish after an hour
const AT_ONCE = 8 // requests
const FOUGHT = 3 // rounds that a match needs to count for the champions
const agent = { 'User-Agent': 'stickfight-archive' }

/** A finished match as the arena reads it. Only named fields get in, so a room or a seal never does.
 *  The key of a fighter is public. It tells champions of the same name apart. */
export function freeze(m) {
  const fighter = f =>
    f && { name: f.name, color: f.color, cheese: f.cheese, dealt: f.dealt, ready: false, ...(f.key && { key: f.key }) }
  return {
    match: m.match,
    status: 'done',
    round: m.round,
    pot: m.pot,
    phase: null,
    since: null,
    deadline: null,
    created: m.created,
    private: !!m.private,
    rules: m.rules,
    ...(m.start && { start: m.start }), // what the START card did under version 1
    ...(m.house && { house: true }),
    ...(m.demo && { demo: true }),
    a: fighter(m.a),
    b: fighter(m.b),
    boards: m.boards ?? m.rounds.at(-1)?.decks ?? { a: [], b: [] },
    rounds: m.rounds,
    winner: m.winner,
    reason: m.reason,
  }
}

/** What the lobby shows of a match. */
export function summary({ boards, rounds, phase, since, deadline, start, ...m }) {
  const kos = side => rounds.filter(r => r.ko && r.winner === side).length
  return { ...m, rounds_played: rounds.length, kos: { a: kos('a'), b: kos('b') } }
}

/**
 * The archive at a glance, which the build writes to /matches/index.json: the list, the champions and the ids for the demo button. The champions are a friendly table
 * and prove nothing: one person can hold two keys and play against themselves. A match counts after three rounds, so
 * that this at least takes some time. Fighters are told apart by key, and by name in matches from before the keys.
 */
export function indexOf(matches) {
  const all = matches.map(summary).sort((x, y) => y.created - x.created || (x.match < y.match ? -1 : 1))
  const fights = all.filter(m => !m.demo)
  const table = new Map()
  for (const m of fights) {
    if (!m.b || m.house || m.rounds_played < FOUGHT || m.reason === 'both fighters left the ring') continue
    for (const side of ['a', 'b']) {
      const f = m[side]
      const key = f.key ?? `name ${f.name.toLowerCase()}`
      if (!table.has(key))
        table.set(key, { name: f.name, color: f.color, big_cheeses: 0, fights: 0, wedges: 0, kos: 0 })
      const row = table.get(key)
      row.big_cheeses += m.winner === side ? 1 : 0
      row.fights += 1
      row.wedges += f.cheese
      row.kos += m.kos[side]
    }
  }
  const champions = [...table.values()].sort(
    (x, y) => y.big_cheeses - x.big_cheeses || y.wedges - x.wedges || x.fights - y.fights,
  )
  const keyless = f => {
    const { key, ...rest } = f ?? {}
    return f && rest
  }
  const list = matches => matches.map(m => ({ ...m, a: keyless(m.a), b: keyless(m.b) }))
  return { matches: list(fights), champions, demos: list(all.filter(m => m.demo)) }
}

export async function readArchive(dir = ARCHIVE) {
  const files = (await readdir(dir)).filter(f => f.endsWith('.json')).sort()
  return Promise.all(files.map(async f => JSON.parse(await readFile(join(dir, f), 'utf8'))))
}

/** False if this match is already there. It is never written again. */
export async function writeMatch(match, dir = ARCHIVE) {
  if (!/^[\w-]{1,40}$/.test(match.match) || match.match === 'index')
    // the build puts the index there
    throw Error(`not a match id: ${match.match}`)
  await mkdir(dir, { recursive: true })
  try {
    await writeFile(join(dir, `${match.match}.json`), JSON.stringify(freeze(match)) + '\n', { flag: 'wx' })
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    throw error
  }
}

/** Every row of the ledger, oldest first, and the time of the site when the reading began. */
async function allRows(site) {
  const rows = []
  let now
  for (let cursor = null; ;) {
    const url = new URL('/_kitshn/data/moves?limit=200', site)
    if (cursor) url.searchParams.set('cursor', cursor)
    const answer = await fetch(url, { headers: agent, signal: AbortSignal.timeout(30_000) })
    if (!answer.ok) throw Error(`${url} answered ${answer.status}`)
    now ??= Date.parse(answer.headers.get('date')) || Date.now()
    const page = await answer.json()
    rows.push(...page.rows)
    cursor = page.cursor
    if (!cursor) return { now, rows: rows.sort((x, y) => x.createdAt - y.createdAt) }
  }
}

/** What the moves of this site are signed for. Without the right answer every match would look like rubbish. */
async function signedFor(address) {
  const answer = await fetch(new URL('/site.json', address), { headers: agent, signal: AbortSignal.timeout(30_000) })
  const { site } = answer.ok ? await answer.json() : {}
  if (typeof site !== 'string') throw Error(`${address} has no /site.json, so its moves cannot be checked`)
  return site
}

/** Whether the site already serves the frozen match. */
async function isServed(site, id) {
  const answer = await fetch(new URL(`/matches/${id}.json`, site), {
    headers: agent,
    signal: AbortSignal.timeout(30_000),
  })
  if (answer.status !== 404 && !answer.ok) throw Error(`the site answered ${answer.status} for match ${id}`)
  return answer.ok && (await answer.json().catch(() => null))?.match === id
}

async function servedOf(site, ids) {
  const served = new Set()
  const queue = [...ids]
  const work = async () => {
    for (let id; (id = queue.pop());) if (await isServed(site, id)) served.add(id)
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work))
  return served
}

async function main() {
  const { values: opt } = parseArgs({
    options: {
      site: { type: 'string', default: SITE },
      delete: { type: 'boolean' },
      card: { type: 'string' },
      dir: { type: 'string', default: ARCHIVE },
    },
  })
  if (opt.delete && !opt.card) throw Error('--delete needs --card ID, the id of the site card (kitshn show stickfight)')
  const { isMatchId, verify, replay } = await import('../src/game/protocol.js')

  const signed = await signedFor(opt.site)
  const { now, rows } = await allRows(opt.site)
  const groups = Map.groupBy(rows, r => String(r.data?.match))
  const served = await servedOf(opt.site, [...groups.keys()].filter(isMatchId))
  const gone = [] // rows that nobody needs: the site serves the match, or there never was one
  let archived = 0
  for (const [id, group] of groups) {
    if (served.has(id)) {
      gone.push({ id, group })
      continue
    }
    const match = replay(await verify(group, signed), { now })
    if (match?.status === 'done' && match.b) {
      if (await writeMatch(match, opt.dir)) archived++
      console.log(`${id}: not on the site yet. Commit and deploy, then run this again with --delete`)
    } else if (match?.status === 'done' || (!match && now - group.at(-1).createdAt > ABANDONED)) {
      gone.push({ id, group })
    }
  }
  console.log(`${rows.length} of 10,000 rows in use. ${archived} finished matches are new in ${opt.dir}`)

  for (const { id, group } of gone) {
    for (const row of group) {
      const input = JSON.stringify({ cardId: opt.card ?? 'CARD', collection: 'moves', action: 'delete', id: row.id })
      if (opt.delete) await promisify(execFile)('kitshn', ['op', 'site.rows_mutate', input])
      else console.log(`kitshn op site.rows_mutate '${input}'`)
    }
    if (opt.delete) console.log(`${JSON.stringify(id.slice(0, 40))}: ${group.length} rows deleted`) // a stranger may have written this id
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
