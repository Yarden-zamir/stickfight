import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VERSION } from '../../src/engine/index.js'
import { missing } from '../../src/game/watch.js'
import { createIdentity, sign } from '../../src/game/protocol.js'
import { openSource } from '../../src/game/source.js'
import { createFightList, findRunning } from '../../src/web/fight-list.js'
import { ORIGIN, createSite } from '../site.js'

const id = n => n.toString(16).padStart(16, '0')
const [ann, bob] = await Promise.all([createIdentity(), createIdentity()])
const sourceOf = site => openSource({ ledger: site.ledger(), fetch: async () => site.answer({}, 404) })
const quit = async (site, n) => site.append(await sign(bob, { match: id(n), kind: 'quit', seat: 'b' }, ORIGIN))

/** A fight that has begun, with so many rows of rubbish. */
async function fight(site, n, { over = true, junk = 40 } = {}) {
  const open = { match: id(n), kind: 'open', at: site.time, name: 'Ann', key: ann.key, rules: VERSION, room: '' }
  site.append(await sign(ann, open, ORIGIN))
  site.append(await sign(bob, { match: id(n), kind: 'join', name: 'Bob', key: bob.key }, ORIGIN))
  if (over) await quit(site, n)
  for (let i = 0; i < junk; i++) site.append({ match: id(n), i })
}
const ids = list => list.all.map(match => match.match).sort()
const from = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => id(a + i))
async function toTheEnd(list) {
  for (let pages = 0; !list.end; pages++) {
    assert.ok(pages < 40, 'the pages never end')
    await list.older()
  }
}

test('a fight stays in the list when newer ones push it out, and one that was running gets its result', async () => {
  const site = createSite()
  await fight(site, 1, { over: false })
  for (let n = 2; n <= 15; n++) await fight(site, n)
  const list = createFightList(sourceOf(site))
  await list.refresh()
  assert.ok(list.all.length < 15, 'the first page is not all')
  await toTheEnd(list)
  assert.deepEqual(ids(list), from(1, 15))
  assert.equal(list.all.find(match => match.match === id(1)).status, 'live')
  for (let n = 16; n <= 18; n++) await fight(site, n)
  await quit(site, 1)
  await list.refresh()
  assert.deepEqual(ids(list), from(1, 18))
  assert.equal(list.all.find(match => match.match === id(1)).status, 'done')
})

test('what happened while the page slept can still be reached', async () => {
  const site = createSite()
  for (let n = 1; n <= 3; n++) await fight(site, n)
  const list = createFightList(sourceOf(site))
  await list.refresh()
  await toTheEnd(list)
  for (let n = 4; n <= 40; n++) await fight(site, n)
  await list.refresh()
  assert.equal(list.end, false)
  await toTheEnd(list)
  assert.deepEqual(ids(list), from(1, 40))
})

test('rubbish that empties the latest fights leaves the way to the older ones open', async () => {
  const site = createSite()
  for (let n = 1; n <= 3; n++) await fight(site, n)
  for (let n = 0; n < 1600; n++) site.append({ match: id(0x5000 + (n >> 5)), n })
  const list = createFightList(sourceOf(site))
  assert.deepEqual(await list.refresh(), [])
  assert.equal(list.end, false)
  await toTheEnd(list)
  assert.deepEqual(ids(list), from(1, 3))
})

test('without an answer the list stays as it is', async () => {
  const site = createSite()
  await fight(site, 1)
  const source = sourceOf(site)
  const list = createFightList(source)
  await list.refresh()
  source.recent = source.older = async () => {
    throw Error('no connection')
  }
  assert.equal(await list.refresh(), null)
  await list.older()
  assert.deepEqual([ids(list), list.end], [[id(1)], false])
})

const running = async (site, own, over = []) => {
  const source = sourceOf(site)
  const practice = {
    sync: async id => {
      throw missing(id)
    },
  }
  const recent = await source.recent()
  return findRunning({ own, recent, practice, source, onOver: id => over.push(id) })
}

test('a rival cannot hide a running fight behind rubbish', async () => {
  const site = createSite()
  await fight(site, 1, { over: false, junk: 70 })
  assert.deepEqual(await sourceOf(site).recent(), [], 'it is missing in the latest')
  assert.equal((await running(site, [id(1)])).match, id(1))
})

test('a fight that is over is told once, and one that nobody knows is passed over', async () => {
  const site = createSite()
  await fight(site, 1, { over: false, junk: 0 })
  await fight(site, 2, { junk: 70 })
  const over = []
  assert.equal((await running(site, [id(9), 'local-1', id(2), id(1)], over)).match, id(1))
  assert.deepEqual(over, [id(2)])
  assert.equal(await running(site, [id(9)]), null)
})

test('no answer is not the same as no fight', async () => {
  const dead = async () => {
    throw Error('no connection')
  }
  const asked = { own: [id(1)], recent: null, practice: {}, source: { read: dead }, onOver() {} }
  assert.equal(await findRunning(asked), undefined)
})
