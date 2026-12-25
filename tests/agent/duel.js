// Two fighters, each a chain of cheese.mjs processes, play a whole match. One of them is killed after it sealed its cards.
// Also a command, to try a running site:   node tests/agent/duel.js http://127.0.0.1:8787
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { player } from '../../tools/build.mjs'
import { improvise } from '../../src/engine/index.js'

const KILLED_IN = 3 // the round

export async function duel(site, { log = () => {} } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'cheese-'))
  try {
    await player(site, dir)
    const room = `duel-${Math.random().toString(36).slice(2)}`
    const start = name => run(dir, ['fight', '--name', name, '--room', room, '--color', '#ff4d6d', '--wait', '60'])
    const [a, b] = await Promise.all([start('Gouda Vibes'), start('Brie Larceny')])
    assert.equal(a.match, b.match, 'both sit in the same match')
    assert.ok(a.your_turn && b.your_turn)
    log(`match ${a.match}`)

    let sealed
    const seen = new Promise(resolve => (sealed = resolve))
    const [first, second] = await Promise.all([
      fight(dir, 'gouda-vibes', a, {
        async lock(round, cards) {
          if (round !== KILLED_IN) return cards()
          await cards({ killWhen: () => isSealed(site, a.match, round) })
          log(`gouda-vibes was killed after sealing round ${round}`)
          sealed()
          return run(dir, ['wait', '--as', 'gouda-vibes', '--wait', '60'])
        },
      }),
      fight(dir, 'brie-larceny', b, {
        async lock(round, cards) {
          if (round === KILLED_IN) await seen
          return cards()
        },
      }),
    ])
    const rows = await moves(site, a.match)
    return { first, second, rows }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function fight(dir, as, state, { lock }) {
  while (state.status === 'live') {
    if (!state.your_turn) {
      state = await run(dir, ['wait', '--as', as, '--wait', '60'])
      continue
    }
    const hand = improvise(state.your_board, state.round, Math.random).map(({ round, ...card }) => card)
    const args = ['cards', String(state.round), '--as', as, '--taunt', "It's cheese o'clock", '--wait', '60']
    state = await lock(state.round, options => run(dir, args, { input: JSON.stringify(hand), ...options }))
  }
  return state
}

/** One call of cheese.mjs. With `killWhen` the process dies without a warning as soon as that is true. */
export function run(dir, args, { input = '', killWhen, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(dir, 'cheese.mjs'), ...args], {
      cwd: dir,
      env: { ...process.env, ...env },
    })
    let out = ''
    let errors = ''
    let over = false
    child.stdout.on('data', chunk => (out += chunk))
    child.stderr.on('data', chunk => (errors += chunk))
    child.on('error', reject)
    child.on('close', code => {
      over = true
      if (killWhen) return resolve(null)
      if (errors) return reject(Error(errors))
      const answer = args[0] === '--help' ? out : JSON.parse(out)
      if (code === 0) resolve(answer)
      else reject(Object.assign(Error(`${answer.error}. ${answer.next}`), { answer }))
    })
    child.stdin.on('error', () => {}) // it may be dead already
    child.stdin.end(input)
    if (killWhen) {
      const look = async () => {
        while (!over && !(await killWhen())) await new Promise(next => setTimeout(next, 30))
        child.kill('SIGKILL')
      }
      look().catch(reject)
    }
  })
}

async function moves(site, match) {
  const query = new URLSearchParams({ where: JSON.stringify({ match }), dir: 'asc', limit: 200 })
  const answer = await fetch(`${site}/_kitshn/data/moves?${query}`)
  return (await answer.json()).rows
}

const isSealed = async (site, match, round) => {
  const seals = (await moves(site, match)).filter(({ data }) => data.kind === 'seal' && data.round === round)
  return seals.length === 1 // the rival waits for this one
}

export function check({ first, second, rows }) {
  const mirror = { won: 'lost', lost: 'won', shared: 'shared' }
  assert.equal(first.status, 'done')
  assert.equal(first.history.length, 6)
  assert.equal(second.result, mirror[first.result])
  assert.deepEqual([first.you.cheese, first.opponent.cheese], [second.opponent.cheese, second.you.cheese])
  assert.deepEqual(
    first.history.map(r => [r.your_hp, r.opponent_hp]),
    second.history.map(r => [r.opponent_hp, r.your_hp]),
  )
  // Three moves per round, or four if both lock at the same moment.
  assert.ok(rows.length >= 20 && rows.length <= 26, `${rows.length} moves`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const result = await duel(process.argv[2], { log: console.log })
  check(result)
  const { first, second, rows } = result
  console.log(
    `${first.watch}\n${first.you.name} ${first.you.cheese} : ${second.you.cheese} ${second.you.name}, ${rows.length} rows`,
  )
}
