import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VERSION } from '../../src/engine/index.js'
import { createIdentity, sign } from '../../src/game/protocol.js'
import { openSource } from '../../src/game/source.js'
import { ORIGIN, createSite } from '../site.js'

const id = n => n.toString(16).padStart(16, '0')
const sourceOf = site => openSource({ ledger: site.ledger(), fetch: async () => site.answer({}, 404) })

/** Adds signed matches that have begun. */
async function fights(site, from, to) {
  const [ann, bob] = [await createIdentity(), await createIdentity()]
  for (let n = from; n <= to; n++) {
    const open = { match: id(n), kind: 'open', at: site.time, name: 'Ann', key: ann.key, rules: VERSION, room: '' }
    site.append(await sign(ann, open, ORIGIN))
    site.append(await sign(bob, { match: id(n), kind: 'join', name: 'Bob', key: bob.key }, ORIGIN))
  }
}

/** Presses "Older fights" like the lobby does, until a page is empty. */
async function browse(source, most = 40) {
  const seen = new Map((await source.recent()).map(match => [match.match, match]))
  for (let pages = 0; ; pages++) {
    assert.ok(pages < most, 'the pages never end')
    const page = await source.older(Math.min(...[...seen.values()].map(match => match.created)))
    if (!page.length) return [...seen.keys()]
    for (const match of page) seen.set(match.match, match)
  }
}

const RUBBISH = {
  'ids that never had a match': (site, n) => site.append({ match: id(0x5000 + (n >> 5)), n }),
  'ids that are no ids': (site, n) => site.append({ match: 'z'.repeat(14) + (10 + (n >> 5)), n }),
  'one match that is far too long': (site, n) => site.append({ match: id(0x5000), n }),
  'rows without a match': (site, n) => site.append({ n }),
}
for (const [name, add] of Object.entries(RUBBISH))
  test(`rubbish does not end the list of older fights: ${name}`, async () => {
    const site = createSite()
    await fights(site, 1, 3)
    for (let n = 0; n < 1500; n++) add(site, n)
    await fights(site, 4, 5)
    assert.deepEqual((await browse(sourceOf(site))).sort(), [1, 2, 3, 4, 5].map(id))
  })

test('rubbish on top does not empty the lobby', async () => {
  const site = createSite()
  await fights(site, 1, 3)
  for (let n = 0; n < 1100; n++) RUBBISH['ids that never had a match'](site, n)
  assert.equal((await sourceOf(site).recent()).length, 3)
})

test('a new row under an old match does not make the pages skip what lies between', async () => {
  const site = createSite()
  await fights(site, 1, 5)
  for (let n = 0; n < 1100; n++) site.append({ match: id(0x5000), n })
  await fights(site, 6, 7)
  site.append({ match: id(1), kind: 'junk' })
  assert.deepEqual((await browse(sourceOf(site))).sort(), [1, 2, 3, 4, 5, 6, 7].map(id))
})

test('matches with rows from before their open do not catch the reader in one page', async () => {
  const site = createSite()
  await fights(site, 1, 2)
  for (let n = 0; n < 9 * 55; n++) site.append({ match: id(0x100 + (n % 9)), n })
  await fights(site, 0x100, 0x108)
  const seen = await browse(sourceOf(site))
  assert.ok([1, 2].every(n => seen.includes(id(n))))
})

test('an archive that never answers does not hold a match back for ever', async () => {
  const site = createSite()
  let signal
  const source = openSource({
    ledger: site.ledger(),
    fetch: async (_, options) => {
      signal = options?.signal
      return site.answer({}, 404)
    },
  })
  await assert.rejects(source.read(id(1)), { code: 'missing' })
  assert.ok(signal instanceof AbortSignal, 'the request has a time limit')
})
