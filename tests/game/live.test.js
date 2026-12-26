// The whole protocol on a real site, run by `kitshn try`. Only when asked for: CHEESE_LIVE=1 node --test tests/game/live.test.js
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { improvise } from '../../src/engine/index.js'
import { createLedger } from '../../src/game/ledger.js'
import { createPlayer } from '../../src/game/player.js'
import { replay, verify } from '../../src/game/protocol.js'
import { STORAGE } from '../../tools/site.mjs'
import { check, duel } from '../agent/duel.js'
import { memoryStore } from '../site.js'

const live = { skip: !process.env.CHEESE_LIVE && 'set CHEESE_LIVE=1', timeout: 90_000 }
// The settings of the real recipe, with a page that needs no build.
const recipe = `import { defineApps, site } from 'kitshn'
export default defineApps({ stickfight: site({
  output: 'public', hostname: 'stickfight', spa: true, ...${JSON.stringify(STORAGE)} }) })`

let dir, site, origin

const freePort = () =>
  new Promise(resolve => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })

before(async () => {
  if (live.skip) return
  dir = await mkdtemp(join(tmpdir(), 'cheese-live-'))
  await mkdir(join(dir, 'public'))
  await writeFile(join(dir, 'public', 'index.html'), 'cheese')
  await writeFile(join(dir, 'kitshn.recipe.ts'), recipe)
  const port = await freePort()
  origin = `http://127.0.0.1:${port}`
  site = spawn('kitshn', ['try', '--port', `${port}`], {
    cwd: dir,
    env: { ...process.env, KITSHN_TRY_AS: 'anonymous' },
  })
  let log = ''
  await new Promise((resolve, reject) => {
    const read = chunk => (log += chunk).includes('runs at') && resolve()
    site.stdout.on('data', read)
    site.stderr.on('data', read)
    site.on('error', reject)
    site.on('exit', () => reject(new Error(log)))
  })
})

after(async () => {
  if (!site) return
  const gone = new Promise(resolve => site.on('exit', resolve))
  site.kill('SIGINT')
  await gone
  await rm(dir, { recursive: true })
})

test('two players meet, fight six rounds, and one of them stops and comes back', live, async () => {
  const newPlayer = store => createPlayer({ ledger: createLedger({ origin }), store })
  const stores = [memoryStore(), memoryStore()]
  const players = stores.map(newPlayer)
  const ids = await Promise.all(players.map((player, i) => player.start({ name: ['Ann', 'Bob'][i], room: 'Cellar' })))
  assert.equal(ids[0], ids[1], 'both arrive at the same moment and meet')
  const id = ids[0]

  const strangers = createLedger({ origin })
  await strangers.post({ match: id, kind: 'quit', seat: 'a', sig: 'x'.repeat(86) })
  const headers = { 'Content-Type': 'application/json', 'X-Kitshn-Requested': '1', Origin: origin }
  const nested = depth => `{"match":"${id}","deep":${'['.repeat(depth)}${']'.repeat(depth)}}`
  const send = body => fetch(`${origin}/_kitshn/data/moves`, { method: 'POST', headers, body })
  const answers = await Promise.all([60, 3000].map(async depth => (await send(nested(depth))).status))
  assert.deepEqual(answers, [201, 500], 'the site refuses JSON that its database cannot read')

  /** Plays until the match is over, or until this player has sealed the cards of round `stop`. */
  async function play(player, stop) {
    const seat = await player.seat(id)
    const signal = new AbortController()
    const last = await player.watch(
      id,
      async match => {
        if (match.phase !== 'seal' || match[seat].ready) return
        await player.lock(id, improvise(match.boards[seat], match.round, Math.random), 'cheese!', {
          round: match.round,
        })
        if (match.round === stop) signal.abort()
      },
      { every: 150, signal: signal.signal },
    )
    return last
  }

  const ann = play(players[0])
  await play(players[1], 3)
  await new Promise(resolve => setTimeout(resolve, 1500))
  const paused = await players[0].sync(id)
  assert.equal(paused.rounds.length < 6, true, 'the match waits for Bob')
  const bob = await play(newPlayer(stores[1]))
  const result = await ann
  assert.equal(result.status, 'done')
  assert.equal(result.rounds.length, 6)
  assert.deepEqual(bob, result, 'both saw the same match')

  const lobby = (await createLedger({ origin }).recent()).find(({ match }) => match === id)
  assert.deepEqual(replay(await verify(lobby.rows, origin), { now: strangers.now() }), result, 'the lobby sees it too')
  const older = before => strangers.older(before).then(page => page.map(({ match }) => match))
  assert.deepEqual(
    [await older(result.created + 1), await older(result.created)],
    [[id], []],
    'the page after it is empty',
  )
  assert.ok(Math.abs(strangers.now() - Date.now()) < 1500)
})

test('two agents play a match on the same site', live, async () => {
  check(await duel(origin))
})
