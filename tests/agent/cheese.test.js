import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { VERSION } from '../../src/engine/index.js'
import { player } from '../../tools/build.mjs'
import { check, duel, run } from './duel.js'
import { startSite } from '../site.js'

const HAND = [
  { at: 'A2', move: 'jump_kick', out: 'right' },
  { at: 'B2', move: 'uppercut', out: 'right' },
]
let site, dir
before(async () => {
  site = await startSite()
  dir = await mkdtemp(join(tmpdir(), 'cheese-'))
  await player(site.origin, dir)
})
after(async () => {
  site.close()
  await rm(dir, { recursive: true, force: true })
})
const fails = async (args, options) => {
  const { answer } = await run(dir, args, options).then(
    () => assert.fail('it worked'),
    error => error,
  )
  assert.ok(answer.next, 'an error says what to do next')
  return answer
}

test('two fighters play a whole match, although one is killed after sealing', async () => {
  check(await duel(site.origin))
})

test('a practice match against the house bot runs without the site', async () => {
  const env = { CHEESE_SITE: 'http://127.0.0.1:9', CHEESE_DIR: join(dir, 'practice') }
  const go = (args, input) => run(dir, args, { env, input })
  let match = await go(['fight', '--house', '--name', 'Solo Swiss'])
  assert.equal(match.your_turn, true)
  assert.equal(match.watch, undefined)
  for (let round = 1; round <= 6; round++)
    match = await go(['cards', String(round)], round === 1 ? JSON.stringify(HAND) : '[]')
  assert.equal(match.status, 'done')
  assert.equal(match.history.length, 6)
})

test('a wait ends at its limit and says how to go on', async () => {
  const started = Date.now()
  const env = { CHEESE_DIR: join(dir, 'lonely') }
  const match = await run(dir, ['fight', '--name', 'Lonely Limburger', '--room', 'nobody', '--wait', '1'], { env })
  assert.ok(Date.now() - started < 5000)
  assert.equal(match.status, 'waiting')
  assert.match(match.next, /wait --as lonely-limburger$/)
  assert.equal((await run(dir, ['quit'], { env })).reason, 'cancelled')
})

test('who gives up waiting does not lose a match that has just begun', async () => {
  for (const [n, leave] of [['quit'], ['fight', '--house', '--name', 'Host']].entries()) {
    const env = { CHEESE_DIR: join(dir, `host${n}`) }
    const friend = { CHEESE_DIR: join(dir, `friend${n}`) }
    const start = (name, env) => run(dir, ['fight', '--name', name, '--room', `begun${n}`, '--wait', '0'], { env })
    const { match } = await start('Host', env)
    assert.equal((await start('Friend', friend)).match, match)
    const answer = await run(dir, leave, { env })
    assert.deepEqual([answer.match, answer.status], [match, 'live'])
    assert.match(answer.note, n ? /still in this match|already joined/ : /already joined/)
    assert.equal((await run(dir, ['quit'], { env })).result, 'lost', 'the second time they mean it')
  }
})

test('keys stay in files that only the owner can read, and off the screen', async () => {
  const home = join(dir, 'secret')
  const env = { CHEESE_DIR: home }
  const match = await run(dir, ['fight', '--name', 'Secret Stilton', '--room', 'x', '--wait', '0'], { env })
  assert.doesNotMatch(JSON.stringify(match), /"(key|salt|d)"/)
  const files = (await readdir(home, { recursive: true, withFileTypes: true })).filter(f => f.isFile())
  assert.ok(files.length)
  for (const f of files) assert.equal((await stat(join(f.parentPath, f.name))).mode & 0o077, 0)
})

test('mistakes send nothing and say what to do', async () => {
  const env = { CHEESE_DIR: join(dir, 'clumsy') }
  assert.match((await fails(['look'], { env })).next, /fight --name/)
  assert.match((await fails(['fight', '--name', '!'], { env })).error, /name must be/)
  assert.match((await fails(['fight', '--name', 'Ab', '--color'], { env })).next, /Quote/)
  await run(dir, ['fight', '--house', '--name', 'Clumsy Colby'], { env })
  assert.match((await fails(['cards', '1', '[{"at":"Z9","move":"jab","out":"up"}]'], { env })).error, /bad cell/)
  assert.match((await fails(['cards', '1', "[{'at'}]"], { env })).error, /not JSON/)
  assert.match((await fails(['cards', '2', '[]'], { env })).error, /round 1, not 2/)
  assert.match((await fails(['dance'], { env })).error, /no command/)
  assert.match((await fails(['fight', '--name', 'Gouda', 'Vibes'], { env })).error, /"Vibes"/)
  assert.match((await fails(['fight', '--name', 'Ab', '--color', 'red'], { env })).error, /not a color/)
})

test('a fighter who is waiting already hears about it', async () => {
  const env = { CHEESE_DIR: join(dir, 'twins') }
  const start = () => run(dir, ['fight', '--name', 'Twin', '--room', 'twins', '--wait', '0'], { env })
  const { match } = await start()
  const again = await start()
  assert.equal(again.match, match)
  assert.match(again.note, /name of its own/)
  await run(dir, ['quit'], { env })
})

test('an old copy asks for the new rules', async () => {
  site.files.set(`/rules/${VERSION + 1}.json`, { version: VERSION + 1 })
  const env = { CHEESE_DIR: join(dir, 'old') }
  assert.match((await fails(['fight', '--name', 'Old Oka'], { env })).next, /curl -O .*cheese\.mjs/)
  site.files.clear()
})

test('cards says what it had to change', async () => {
  const env = { CHEESE_DIR: join(dir, 'wordy') }
  await run(dir, ['fight', '--house', '--name', 'Wordy Wensleydale'], { env })
  const named = HAND.map((card, i) => ({ ...card, name: i ? 'Bang' : 'Up, up and away' }))
  const args = ['cards', '1', JSON.stringify(named), '--taunt', 'So much to say. '.repeat(8)]
  const { note, last_round } = await run(dir, args, { env })
  assert.match(note, /the name of A2 became "Up up and away", your taunt became "So much/)
  assert.doesNotMatch(note, /B2/)
  assert.match(last_round[0], /^1 \| you/)
  const second = await run(dir, ['cards', '2', '[]', '--taunt', 'Fine', '--beats'], { env })
  assert.equal(second.note, undefined)
  assert.ok(second.last_round[0].you.path)
})

test('simulate uses the boards of the match', async () => {
  const env = { CHEESE_DIR: join(dir, 'lab') }
  await run(dir, ['fight', '--house', '--name', 'Lab Rat'], { env })
  const one = await run(dir, ['simulate', JSON.stringify({ cards: HAND })], { env })
  assert.equal(one.result, 'won')
  assert.match(one.beats[0], /^1 \| you jump_kick A2/)
  assert.ok(
    (await run(dir, ['simulate', '--beats'], { env, input: JSON.stringify({ cards: HAND }) })).beats[0].you.path,
  )
  const input = JSON.stringify({ cards: { leap: HAND, wait: [] }, opponent_cards: [[], HAND] })
  const many = await run(dir, ['simulate'], { env, input })
  assert.equal(many.best, 'leap')
  assert.match(many.ideas[0]['vs reply 1'], /^won \+\d+/)
})
