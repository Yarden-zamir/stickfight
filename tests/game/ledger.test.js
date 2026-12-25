import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClock } from '../../src/game/ledger.js'
import { WAIT, createIdentity } from '../../src/game/protocol.js'
import { createSite, recent } from './site.js'

const id = n => n.toString(16).padStart(16, '0')

test('match reads all pages, oldest first', async () => {
  const site = createSite()
  for (let n = 0; n < 450; n++) site.append({ match: id(n % 2), n })
  const rows = await site.ledger().match(id(1))
  assert.equal(rows.length, 225)
  assert.deepEqual(
    rows.map(row => row.data.n),
    rows.map((_, i) => 2 * i + 1),
  )
  assert.deepEqual(Object.keys(rows[0]), ['id', 'createdAt', 'data'])
})

test('opens: fresh ones of the room, oldest first', async () => {
  const site = createSite()
  const { key } = await createIdentity()
  const open = (n, room = '') => site.append({ match: id(n), kind: 'open', key, rules: 3, room })
  open(1)
  site.time += WAIT
  for (let n = 2; n < 300; n++) open(n)
  open(300, id(7))
  site.append({ match: id(301), kind: 'open', room: '' })
  const found = await site.ledger().opens('')
  assert.deepEqual([found.length, found[0].data.match, found.at(-1).data.match], [298, id(2), id(299)])
  assert.equal((await site.ledger().opens(id(7))).length, 1)
})

test('waits after 429, gives up on a refusal', async () => {
  const site = createSite()
  let asked = 0
  site.before = async () => (++asked === 1 ? site.answer({}, 429, { 'Retry-After': '1' }) : undefined)
  const pauses = []
  await site.ledger(async ms => pauses.push(ms)).post({ match: id(1) })
  assert.deepEqual([asked, pauses], [2, [1000]])
  site.before = async () => (asked++, site.answer({ error: { message: 'too large' } }, 413))
  asked = 0
  await assert.rejects(site.ledger().post({}), { message: 'too large', status: 413 })
  assert.equal(asked, 1)
})

test('recent: whole matches, newest first, whatever strangers write', async () => {
  const site = createSite()
  for (let n = 1; n <= 30; n++) for (let i = 0; i < 26; i++) site.append({ match: id(n), i })
  for (let i = 0; i < 300; i++) site.append({ match: id(30), junk: i })
  for (const match of [null, 5, {}, [], 'short', undefined]) site.append({ match })
  const deep = { id: 'deep', createdAt: ++site.time, data: '{"match":' + '['.repeat(3000) + ']'.repeat(3000) + '}' }
  assert.ok(recent([...site.rows, deep]).length > 400)
  const matches = await site.ledger().recent()
  assert.deepEqual(
    matches.map(m => m.match),
    Array.from({ length: 17 }, (_, i) => id(30 - i)),
  )
  assert.deepEqual(
    matches.map(m => m.rows.length),
    [60, ...Array(16).fill(26)],
  )
  assert.ok(matches[1].rows.every((row, i) => row.data.i === i))
})

test('the clock narrows down, and starts again when somebody sets the local one', () => {
  let local = 1000
  const clock = createClock(() => local)
  assert.equal(clock.now(), 1000)
  clock.learn(5000, 5999, 900, 1000) // Date header: 4000 to 5099 ahead
  clock.learn(5500, 5500, 950, 1000) // createdAt: 4500 to 4550 ahead
  assert.equal(clock.now(), 5525)
  local = 90_000
  clock.learn(6000, 6000, 90_000, 90_000)
  assert.equal(clock.now(), 6000)
})
