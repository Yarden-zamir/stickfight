// Moves finished matches out of the ledger, which holds 10,000 rows, into archive/, which outlives changes of the rules.
//
//   node tools/archive.mjs                      write finished matches to archive/ and print what else to do
//   node tools/archive.mjs --delete --card ID   delete the rows of matches whose file is already live on the site
//
// Run it, commit and deploy, then run it with --delete. A row is only deleted once the site serves the frozen match.
import { execFile } from 'node:child_process'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { SITE } from './site.mjs'

export const ARCHIVE = fileURLToPath(new URL('../archive/', import.meta.url))
const ABANDONED = 60 * 60 * 1000 // rows without a valid match are rubbish after an hour
const agent = { 'User-Agent': 'stickfight-archive' }

/** A finished match as the arena reads it. Only named fields get in, so a room or a key never does. */
export function freeze(m) {
  const fighter = f => f && { name: f.name, color: f.color, cheese: f.cheese, dealt: f.dealt, ready: false }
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

/** The archive at a glance: the list, the champions and the ids for the demo button. */
export function indexOf(matches) {
  const all = matches.map(summary).sort((x, y) => y.created - x.created || (x.match < y.match ? -1 : 1))
  const fights = all.filter(m => !m.demo)
  const table = new Map()
  for (const m of fights) {
    if (!m.b || m.house || m.reason === 'both fighters left the ring') continue
    for (const side of ['a', 'b']) {
      const f = m[side]
      const key = f.name.toLowerCase()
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
  return { matches: fights, champions, demos: all.filter(m => m.demo) }
}

export async function readArchive(dir = ARCHIVE) {
  const files = (await readdir(dir)).filter(f => f.endsWith('.json') && f !== 'index.json').sort()
  return Promise.all(files.map(async f => JSON.parse(await readFile(join(dir, f), 'utf8'))))
}

export async function writeIndex(dir = ARCHIVE) {
  const index = indexOf(await readArchive(dir))
  await writeFile(join(dir, 'index.json'), JSON.stringify(index) + '\n')
  return index
}

export async function writeMatch(match, dir = ARCHIVE) {
  if (!/^[\w-]{1,40}$/.test(match.match) || match.match === 'index') throw Error(`not a match id: ${match.match}`)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, `${match.match}.json`), JSON.stringify(freeze(match)) + '\n')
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
  const { verify, replay } = await import('../src/game/protocol.js')

  const { now, rows } = await allRows(opt.site)
  const groups = Map.groupBy(rows, r => String(r.data?.match))
  const over = []
  for (const [id, group] of groups) {
    const match = replay(await verify(group), { now })
    const last = group.at(-1).createdAt
    if (match?.status === 'done') over.push({ id, group, match: match.b ? match : null })
    else if (!match && now - last > ABANDONED) over.push({ id, group, match: null })
  }

  const fights = over.filter(o => o.match)
  for (const { match } of fights) await writeMatch(match, opt.dir)
  if (fights.length) await writeIndex(opt.dir)
  console.log(`${rows.length} of 10,000 rows in use. ${fights.length} finished matches are in ${opt.dir}`)

  // A match goes only when the site already serves its file. Rows that never became a match have nothing to keep.
  const gone = []
  for (const o of over) {
    if (o.match) {
      const live = await fetch(new URL(`/matches/${o.id}.json`, opt.site), {
        headers: agent,
        signal: AbortSignal.timeout(30_000),
      })
      const served = live.ok && (await live.json().catch(() => null))
      if (served?.match !== o.id) {
        console.log(`${o.id}: not on the site yet. Commit and deploy, then run this again with --delete`)
        continue
      }
    }
    gone.push(o)
  }
  for (const { id, group } of gone) {
    for (const row of group) {
      const input = JSON.stringify({ cardId: opt.card ?? 'CARD', collection: 'moves', action: 'delete', id: row.id })
      if (opt.delete) await promisify(execFile)('kitshn', ['op', 'site.rows_mutate', input])
      else console.log(`kitshn op site.rows_mutate '${input}'`)
    }
    if (opt.delete) console.log(`${id}: ${group.length} rows deleted`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
