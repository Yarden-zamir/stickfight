import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClock } from '../../src/game/ledger.js'
import { WAIT, createIdentity, sign } from '../../src/game/protocol.js'
import { ORIGIN, createSite } from '../site.js'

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

test('opens: the newest signed ones of the room, each match once', async () => {
  const site = createSite()
  const ann = await createIdentity()
  const room = id(7)
  const open = async (n, more) => {
    const data = { match: id(n), kind: 'open', at: site.time, key: ann.key, rules: 3, room: '', ...more }
    return site.append(await sign(ann, data, ORIGIN))
  }
  const ids = async (...args) => (await site.ledger().opens(...args)).map(row => row.data.match)
  await open(1)
  site.time += WAIT
  for (let n = 2; n < 80; n++) await open(n)
  await open(300, { room, door: 'a'.repeat(64) })
  await open(301, { room })
  const { data } = await open(80)
  for (let n = 0; n < 250; n++) site.append(n % 2 ? data : { ...data, match: id(500 + n), sig: 'x' })
  let gets = 0
  site.before = async () => void gets++
  const newest = Array.from({ length: 60 }, (_, i) => id(80 - i))
  assert.deepEqual(await ids(''), newest)
  assert.equal(gets, 2)
  assert.deepEqual(await ids(room), [id(300)], 'an open in a room needs a door')
  assert.deepEqual(await ids('', ({ match }) => match < id(5)), [id(4), id(3), id(2)], 'only what is wanted counts')
})

test('opens: a stranger cannot stop the search with a row that nobody can read', async () => {
  const site = createSite()
  const ann = await createIdentity()
  const deep = JSON.parse('['.repeat(40) + ']'.repeat(40))
  for (const match of [deep, null, 5, {}, 'x'])
    site.append({ match, kind: 'open', at: site.time, key: ann.key, rules: 3, room: '', sig: 'x' })
  const asked = []
  await site.ledger().opens('', data => asked.push(data))
  assert.deepEqual(asked, [])
})

test('match: later looks ask only for what is new', async () => {
  const site = createSite()
  const ledger = site.ledger()
  for (let n = 0; n < 600; n++) site.append({ match: id(1), n })
  assert.equal((await ledger.match(id(1))).length, 600)
  const asked = []
  site.before = async ({ query }) => void asked.push(query.get('limit'))
  const numbers = async () => (await ledger.match(id(1))).map(row => row.data.n)
  const upTo = n => Array.from({ length: n }, (_, i) => i)
  assert.deepEqual(await numbers(), upTo(600))
  site.append({ match: id(1), n: 600 })
  assert.deepEqual(await numbers(), upTo(601))
  assert.deepEqual(asked, ['10', '10'])
  asked.length = 0
  for (let n = 601; n < 612; n++) site.append({ match: id(1), n })
  assert.deepEqual(await numbers(), upTo(612))
  assert.deepEqual(asked, ['10', '20'], 'one more than ten does not cost a page of 200')
  for (let n = 612; n < 1100; n++) site.append({ match: id(1), n })
  assert.deepEqual(await numbers(), upTo(1100))
  assert.deepEqual(asked.slice(2), ['10', '20', '40', '80', '160', '200'])
  site.rows.length = 0
  site.append({ match: id(1), n: 0 })
  assert.deepEqual(await numbers(), [0], 'the owner has deleted the old rows')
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

test('a site that asks for hours of patience is a refusal, not a reason to hang', async () => {
  const site = createSite()
  const pauses = []
  site.before = async () => site.answer({ error: { message: 'come back later' } }, 429, { 'Retry-After': '86400' })
  await assert.rejects(site.ledger(async ms => pauses.push(ms)).match(id(1)), { status: 429 })
  assert.deepEqual(pauses, [])
})

test('recent: whole matches, newest first, whatever strangers write', async () => {
  const site = createSite()
  for (let n = 1; n <= 30; n++) for (let i = 0; i < 26; i++) site.append({ match: id(n), i })
  for (const match of [null, 5, {}, [], 'short', undefined, ['0123456789ab'], 'z'.repeat(16)]) site.append({ match })
  const matches = await site.ledger().recent()
  assert.deepEqual(
    matches.map(m => m.match),
    Array.from({ length: 19 }, (_, i) => id(30 - i)),
  )
  assert.ok(matches.every(m => m.rows.length === 26 && m.rows.every((row, i) => row.data.i === i)))
})

test('older: page by page, every match of the ledger comes exactly once', async () => {
  const site = createSite()
  for (let n = 1; n <= 70; n++) for (let i = 0; i < 26; i++) site.append({ match: id(n), i })
  const seen = []
  let page = await site.ledger().recent()
  while (page.length) {
    seen.push(...page.map(m => m.match))
    page = await site.ledger().older(page.at(-1).rows[0].createdAt)
  }
  assert.deepEqual(
    seen,
    Array.from({ length: 70 }, (_, i) => id(70 - i)),
  )
})

test('recent never returns a part of a match', async () => {
  const site = createSite()
  site.append({ match: id(1), first: true })
  for (let i = 0; i < 1000; i++) site.append({ match: id(100 + i) })
  site.append({ match: id(1), last: true })
  for (let i = 0; i < 61; i++) site.append({ match: id(2), i })
  for (let i = 0; i < 60; i++) site.append({ match: id(3), i })
  const sizes = new Map((await site.ledger().recent()).map(m => [m.match, m.rows.length]))
  assert.deepEqual([sizes.get(id(2)), sizes.get(id(3))], [undefined, 60])
  assert.ok([undefined, 2].includes(sizes.get(id(1))))
  site.rows.splice(1, 1000)
  assert.equal((await site.ledger().recent()).at(-1).rows.length, 2)
})

test('post gives up at its latest time instead of waiting past it', async () => {
  const site = createSite()
  const ledger = site.ledger(async ms => void (site.time += ms))
  await ledger.post({ match: id(1) }) // learns the time
  let tries = 0
  site.before = async () => (tries++, site.answer({}, 429, { 'Retry-After': '60' }))
  await assert.rejects(ledger.post({}, { until: ledger.now() + 30_000 }), { code: 'late' })
  await assert.rejects(ledger.post({}, { until: ledger.now() - 5_000 }), { code: 'late' })
  assert.equal(tries, 1)
})

test('the clock narrows down, and starts again when somebody sets the local one', () => {
  let local = 1000
  const clock = createClock(() => local)
  assert.equal(clock.now(), 1000)
  clock.learn(5000, 5999, 900, 1000) // Date header: 4000 to 5099 ahead
  clock.learn(5500, 5500, 950, 1000) // createdAt: 4500 to 4550 ahead
  assert.equal(clock.now(), 5525)
  assert.equal(clock.earliest(900), 5400)
  local = 90_000
  clock.learn(6000, 6000, 90_000, 90_000)
  assert.equal(clock.now(), 6000)
})

test('a local clock that is set back during a request does not make the site look later than it is', () => {
  let local = 1_000_000
  const clock = createClock(() => local)
  clock.learn(5_000_000, 5_000_000, local, local)
  const sent = local
  local -= 600_000
  clock.learn(5_000_100, 5_000_100, sent, local)
  assert.deepEqual([clock.now(), clock.earliest(local)], [5_000_100, 5_000_100])
})
