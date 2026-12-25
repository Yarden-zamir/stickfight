import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VERSION, improvise } from '../../src/engine/index.js'
import { createPlayer } from '../../src/game/player.js'
import { REVEAL, STALE, TURN, WAIT, createIdentity, replay, sign, verify } from '../../src/game/protocol.js'
import { createSite, memoryStore } from './site.js'

const JAB = [{ at: 'A2', move: 'jab', out: 'right' }]
const KICK = [{ at: 'A2', move: 'kick', out: 'right' }]
const SECOND = 1000

const newPlayer = (site, store = memoryStore()) => ({ store, ...createPlayer({ ledger: site.ledger(), store }) })
const state = async (site, id) =>
  replay(await verify(site.rows.filter(row => row.data.match === id)), { now: site.time })
/** The matches of the site that still wait or are fought. */
async function alive(site) {
  const ids = [...new Set(site.rows.map(row => row.data.match))]
  const matches = await Promise.all(ids.map(id => state(site, id)))
  return matches.filter(m => m && m.status !== 'done')
}
async function pair(site) {
  const [ann, bob] = [newPlayer(site), newPlayer(site)]
  const id = await ann.start({ name: 'Ann' })
  assert.equal(await bob.start({ name: 'Bob' }), id)
  return { ann, bob, id }
}

test('six rounds between two players', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  assert.deepEqual([await ann.seat(id), await bob.seat(id), await newPlayer(site).seat(id)], ['a', 'b', null])
  for (let round = 1; round <= 6; round++) {
    const { boards } = await ann.sync(id)
    const after = await ann.lock(id, improvise(boards.a, round, Math.random), 'hi <b>', { round })
    assert.deepEqual([after.phase, after.a.ready], ['seal', true])
    assert.equal(site.moves(id, 'show').length, 2 * round - 2, 'nobody shows before both have sealed')
    await bob.lock(id, improvise(boards.b, round, Math.random))
    await ann.sync(id)
    await bob.sync(id)
  }
  const m = await ann.sync(id)
  assert.equal(m.status, 'done')
  assert.equal(m.rounds.length, 6)
  assert.equal(m.rounds[0].taunts.a, 'hi b')
  assert.equal(site.rows.length, 26)
  assert.deepEqual(await bob.sync(id), m)
})

test('bad cards, a wrong round and a wrong name are refused before anything is sent', async () => {
  const site = createSite()
  const { ann, id } = await pair(site)
  const rows = site.rows.length
  await assert.rejects(ann.lock(id, [{ at: 'Z1' }]), { name: 'BadCard' })
  await assert.rejects(ann.lock(id, JAB, '', { round: 2 }), /round 2, now is round 1/)
  await assert.rejects(newPlayer(site).lock(id, JAB), /do not fight/)
  await assert.rejects(newPlayer(site).start({ name: '<b>' }), /name must be/)
  await assert.rejects(ann.sync('f'.repeat(16)), { code: 'missing' })
  assert.equal(site.rows.length, rows)
})

test('players who arrive together end up in one match', async () => {
  const runs = Array.from({ length: 80 }, (_, n) => [n % 2 ? 'Fondue Club' : '', n >> 1])
  await Promise.all(
    runs.map(async ([room, n]) => {
      const site = createSite()
      site.before = site.after = () => new Promise(resolve => setTimeout(resolve, Math.random() * 3))
      const players = Array.from({ length: 2 + (n % 5) }, () => newPlayer(site))
      const ids = await Promise.all(players.map((player, i) => player.start({ name: `P${i}`, room })))
      const matches = await alive(site)
      const waiting = matches.filter(m => m.status === 'waiting')
      assert.equal(waiting.length, players.length % 2, `${players.length} players`)
      assert.equal(matches.length, Math.ceil(players.length / 2))
      for (const [i, player] of players.entries()) assert.ok(await player.seat(ids[i]))
    }),
  )
})

test('both look, find nobody, and open at the same moment', async () => {
  const site = createSite()
  let looking = 0
  let go
  const both = new Promise(resolve => (go = resolve))
  site.before = async ({ method }) => {
    if (method === 'POST' && ++looking <= 2) {
      if (looking === 2) go()
      await both
    }
  }
  const [ann, bob] = [newPlayer(site), newPlayer(site)]
  const ids = await Promise.all([ann.start({ name: 'Ann' }), bob.start({ name: 'Bob' })])
  assert.equal(ids[0], ids[1])
  assert.equal((await alive(site)).length, 1)
  assert.equal(new Set(site.rows.filter(row => row.data.kind === 'open').map(row => row.data.match)).size, 2)
})

test('somebody joins the younger match just before it is taken back: then that match is on', async () => {
  const site = createSite()
  const [ann, bob, cat] = [newPlayer(site), newPlayer(site), await createIdentity()]
  site.before = async ({ method, data }) => {
    if (method !== 'POST') return
    if (data.kind === 'open' && data.name === 'Bob' && !site.rows.length) await ann.start({ name: 'Ann' })
    if (data.kind === 'close')
      site.append(await sign(cat, { match: data.match, kind: 'join', name: 'Cat', color: '', key: cat.key }))
  }
  const id = await bob.start({ name: 'Bob' })
  const m = await state(site, id)
  assert.deepEqual([m.status, m.a.name, m.b.name], ['live', 'Bob', 'Cat'])
  assert.equal((await alive(site)).filter(other => other.status === 'waiting').length, 1, 'Ann still waits')
})

test('rooms are apart, and matches of other rules or about to expire are not joined', async () => {
  const site = createSite()
  const ids = [await newPlayer(site).start({ name: 'Ann' }), await newPlayer(site).start({ name: 'Bob', room: 'x' })]
  assert.notEqual(ids[0], ids[1])
  assert.equal(await newPlayer(site).start({ name: 'Cat', room: ' X ' }), ids[1])
  assert.ok(
    site.rows.every(row => !JSON.stringify(row).includes('"x"')),
    'the room name stays secret',
  )
  site.time += WAIT - 5 * SECOND
  assert.notEqual(await newPlayer(site).start({ name: 'Dan' }), ids[0])

  const old = createSite()
  const eve = await createIdentity()
  old.append(
    await sign(eve, { match: 'e'.repeat(16), kind: 'open', name: 'Eve', key: eve.key, rules: VERSION - 1, room: '' }),
  )
  old.append({ match: 'd'.repeat(16), kind: 'open', name: 'Forged', key: eve.key, rules: VERSION, room: '', sig: 'x' })
  const id = await newPlayer(old).start({ name: 'Ann' })
  assert.equal((await state(old, id)).a.name, 'Ann')
})

test('a second tab goes on with the same match, and nobody meets themselves', async () => {
  const run = async () => {
    const site = createSite()
    site.before = () => new Promise(resolve => setTimeout(resolve, Math.random() * 3))
    const store = memoryStore()
    const tabs = [newPlayer(site, store), newPlayer(site, store)]
    const ids = await Promise.all(tabs.map(tab => tab.start({ name: 'Ann' })))
    assert.equal(ids[0], ids[1])
    assert.equal((await alive(site)).length, 1)
    assert.equal(await newPlayer(site).start({ name: 'Bob' }), ids[0])
    assert.equal(await tabs[1].start({ name: 'Ann', room: 'elsewhere' }), ids[0], 'a live match goes on')
    assert.equal(await tabs[0].seat(ids[0]), 'a')
  }
  await Promise.all(Array.from({ length: 20 }, run))
})

test('waiting in one room and asking for another takes the first match back', async () => {
  const site = createSite()
  const ann = newPlayer(site)
  const first = await ann.start({ name: 'Ann' })
  const second = await ann.start({ name: 'Ann', room: 'x' })
  assert.notEqual(first, second)
  assert.equal((await state(site, first)).reason, 'cancelled')
})

test('two tabs seal different cards: the first seal counts and can be opened by both', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  const tab = newPlayer(site, ann.store)
  const results = await Promise.allSettled([ann.lock(id, JAB), tab.lock(id, KICK)])
  assert.deepEqual(results.map(r => r.status).sort(), ['fulfilled', 'rejected'])
  assert.match(results.find(r => r.reason).reason.message, /already locked/)
  await bob.lock(id, JAB)
  const m = await tab.sync(id)
  assert.equal(m.round, 2)
  assert.equal(m.boards.a[0].move, results[0].value ? 'jab' : 'kick')
  assert.equal(site.moves(id, 'seal').filter(row => row.data.seat === 'a').length, 2)
})

test('lost replies and lost requests change nothing', async () => {
  const site = createSite()
  let n = 0
  const lose = async () => {
    if (++n % 3 === 0) throw new TypeError('connection lost')
  }
  site.before = site.after = lose
  const { ann, bob, id } = await pair(site)
  for (let round = 1; round <= 2; round++) {
    await ann.lock(id, JAB)
    await bob.lock(id, KICK)
    await ann.sync(id)
    await bob.sync(id)
  }
  const m = await ann.sync(id)
  assert.deepEqual([m.round, m.boards.a.length, m.boards.b.length], [3, 2, 2])
  assert.ok(site.rows.length > 10, 'some moves arrived twice')
})

test('the site takes a seal but every answer is lost: the player goes on later', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  const refuse = () => site.answer({ error: { message: 'gone' } }, 410)
  site.before = async ({ data }) => {
    if (data?.kind !== 'seal') return
    site.append(data)
    return refuse()
  }
  await assert.rejects(ann.lock(id, JAB), { message: 'gone', status: 410 })
  site.before = async () => {}
  await ann.lock(id, JAB) // the same again is fine
  await assert.rejects(ann.lock(id, KICK), /already locked/)
  await bob.lock(id, JAB)
  assert.equal((await newPlayer(site, ann.store).sync(id)).boards.a.length, 1)
})

test('a join whose answer is lost is found again', async () => {
  const site = createSite()
  const id = await newPlayer(site).start({ name: 'Ann' })
  const store = memoryStore()
  site.before = async ({ data }) => {
    if (data?.kind !== 'join') return
    site.append(data)
    return site.answer({}, 410)
  }
  await assert.rejects(newPlayer(site, store).start({ name: 'Bob' }))
  site.before = async () => {}
  assert.equal(await newPlayer(site, store).start({ name: 'Bob' }), id)
  assert.equal(await newPlayer(site, store).seat(id), 'b')
})

test('a rival who does not play: pass, pass, over', async () => {
  const site = createSite()
  const { ann, id } = await pair(site)
  await ann.lock(id, JAB)
  site.time += TURN - 5 * SECOND
  await ann.sync(id)
  assert.equal(site.moves(id, 'late').length, 0, 'not too early')
  site.time += 10 * SECOND
  await ann.sync(id) // learns the time of the site
  assert.equal((await ann.sync(id)).round, 2)
  await ann.lock(id, KICK)
  site.time += TURN + 5 * SECOND
  await ann.sync(id)
  const m = await ann.sync(id)
  assert.deepEqual([m.status, m.winner, m.reason], ['done', 'a', 'opponent missed two rounds in a row'])
})

test('a rival who sees the cards and does not show loses', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  await ann.lock(id, JAB)
  bob.store.set = async key => bob.store.entries.set(key, null) // he loses his cards
  await bob.lock(id, JAB)
  await ann.sync(id)
  site.time += REVEAL + 5 * SECOND
  await ann.sync(id)
  const m = await ann.sync(id)
  assert.deepEqual([m.winner, m.reason], ['a', 'opponent did not show the sealed cards'])
})

test('quit: gives up a match, or takes a waiting one back', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  assert.equal((await bob.quit(id)).winner, 'a')
  assert.equal((await bob.quit(id)).winner, 'a')
  const next = await ann.start({ name: 'Ann' })
  assert.notEqual(next, id)
  assert.equal((await ann.quit(next)).reason, 'cancelled')
})

test('watch reports every change, shows by itself and ends with the match', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  const seen = []
  const watching = ann.watch(id, m => seen.push([m.round, m.phase, m.a.ready, m.b.ready].join()), { every: 5 })
  const other = bob.watch(id, () => {}, { every: 5 })
  await ann.lock(id, JAB)
  await bob.lock(id, JAB)
  while (!seen.some(line => line.startsWith('2'))) await new Promise(resolve => setTimeout(resolve, 5))
  await ann.quit(id)
  const [last] = await Promise.all([watching, other])
  assert.equal(last.winner, 'b')
  assert.equal(new Set(seen).size, seen.length, 'no news twice')
})

test('watch survives a lost connection, stops on a signal and refuses unknown matches', async () => {
  const site = createSite()
  const { ann, id } = await pair(site)
  await assert.rejects(
    ann.watch('f'.repeat(16), () => {}),
    { code: 'missing' },
  )
  let failures = 0
  const errors = []
  site.before = async () => (failures++ < 2 ? site.answer({}, 404) : undefined)
  const stop = new AbortController()
  const last = await ann.watch(id, () => stop.abort(), { every: 5, signal: stop.signal, onError: e => errors.push(e) })
  assert.equal(errors.length, 2)
  assert.equal(last.match, id)
})

test('a match that was left alone is over for everybody', async () => {
  const site = createSite()
  const { ann, id } = await pair(site)
  site.time += STALE + 5 * SECOND
  await ann.sync(id)
  assert.equal((await ann.sync(id)).reason, 'both fighters left the ring')
  assert.notEqual(await ann.start({ name: 'Ann' }), id)
})
