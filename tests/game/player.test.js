import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VERSION, improvise } from '../../src/engine/index.js'
import { createPlayer } from '../../src/game/player.js'
import { REVEAL, STALE, TURN, WAIT, createIdentity, replay } from '../../src/game/protocol.js'
import * as protocol from '../../src/game/protocol.js'
import { createBell, follow } from '../../src/game/watch.js'
import { ORIGIN, createSite, memoryStore } from '../site.js'

const sign = (me, data) => protocol.sign(me, data, ORIGIN)
const verify = rows => protocol.verify(rows, ORIGIN)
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
  assert.equal(site.rows.length, 20)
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
    await sign(eve, {
      match: 'e'.repeat(16),
      kind: 'open',
      at: old.time,
      name: 'Eve',
      key: eve.key,
      rules: VERSION - 1,
      room: '',
    }),
  )
  old.append({
    match: 'd'.repeat(16),
    kind: 'open',
    at: old.time,
    name: 'Forged',
    key: eve.key,
    rules: VERSION,
    room: '',
    sig: 'x',
  })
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

test('the same cards again are fine even when their round is over by then', async () => {
  for (const last of [1, 6]) {
    const site = createSite()
    const { ann, bob, id } = await pair(site)
    for (let round = 1; round <= last; round++) {
      await ann.lock(id, JAB, '', { round })
      if (round < last) await bob.lock(id, KICK, '', { round })
      if (round < last) await ann.sync(id)
    }
    // The show lands, but the answer and everything after it is lost. Meanwhile the rival opens the seal.
    let lost = false
    site.before = async () => {
      if (lost) throw new TypeError('fetch failed')
    }
    site.after = async ({ data }) => {
      if (data.kind !== 'show' || data.seat !== 'b') return
      lost = true
      throw new TypeError('fetch failed')
    }
    await assert.rejects(bob.lock(id, KICK, '', { round: last }), /fetch failed/)
    site.before = site.after = async () => {}
    assert.equal((await ann.sync(id)).rounds.length, last)
    assert.equal((await bob.lock(id, KICK, '', { round: last })).rounds.length, last)
    await assert.rejects(bob.lock(id, JAB, '', { round: last }), last === 6 ? /match is done/ : /now is round 2/)
  }
})

test('after a release, a wait under the old rules is taken back: nobody can join it any more', async () => {
  for (const room of ['', 'cellar 8371']) {
    const site = createSite()
    const [me, store, old] = [await createIdentity(), memoryStore(), 'a'.repeat(16)]
    const door = room && { door: protocol.roomDoor(old, room) }
    const data = { match: old, kind: 'open', at: site.time, name: 'Ann', key: me.key, rules: VERSION - 1 }
    site.append(await sign(me, { ...data, room: protocol.roomId(room), ...door }))
    await store.set('identity', me)
    await store.set(`seat:${old}`, me)
    await store.set('current', { match: old, room: protocol.roomId(room) })
    const id = await newPlayer(site, store).start({ name: 'Ann', room })
    assert.notEqual(id, old)
    assert.equal((await state(site, old)).reason, 'cancelled')
    assert.equal(await newPlayer(site).start({ name: 'Bob', room }), id)
  }
})

test('a time per round that no match can have is refused, not silently changed', async () => {
  const site = createSite()
  for (const turn of [0, 59, 901, 90.5, '120', null, NaN])
    await assert.rejects(newPlayer(site).start({ name: 'Ann', turn }), /60 to 900/, String(turn))
  assert.equal(site.rows.length, 0)
  assert.equal((await state(site, await newPlayer(site).start({ name: 'Ann', turn: 60 }))).turn, 60_000)
})

test('a stranger cannot keep a friend out of a room with a row that nobody can read', async () => {
  const site = createSite()
  const room = 'cheese-abcdefgh23456789'
  const id = await newPlayer(site).start({ name: 'Host', room })
  const { door, ...open } = site.rows[0].data
  site.append({ ...open, door, match: JSON.parse('['.repeat(40) + ']'.repeat(40)) })
  assert.equal(await newPlayer(site).start({ name: 'Friend', room }), id)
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
  bob.store.set = async key => bob.store.entries.set(key, null) // he loses his cards
  await bob.lock(id, JAB)
  await ann.lock(id, JAB)
  await bob.sync(id)
  site.time += REVEAL + 5 * SECOND
  await ann.sync(id)
  const m = await ann.sync(id)
  assert.deepEqual([m.winner, m.reason], ['a', 'opponent did not show the sealed cards'])
})

test('the second to lock shows at once, and only the first has to come back', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  await ann.lock(id, JAB)
  const m = await bob.lock(id, KICK)
  assert.deepEqual([site.moves(id, 'seal').length, site.moves(id, 'show').length], [1, 1])
  assert.deepEqual([m.phase, m.a.ready, m.b.ready, m.round], ['show', false, true, 1])
  await bob.lock(id, KICK) // the same again is fine
  await assert.rejects(bob.lock(id, JAB), /already locked/)
  assert.equal(site.rows.length, 4)
  site.time += REVEAL - 5 * SECOND
  const after = await ann.sync(id)
  assert.deepEqual([after.round, after.boards.b[0].move], [2, 'kick'])
})

test('no seal but the true one of this round makes a player show', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  const [a, eve] = [await ann.store.get(`seat:${id}`), await createIdentity()]
  const seal = { match: id, kind: 'seal', seat: 'a', round: 1, hash: 'e'.repeat(64) }
  site.append(await sign(eve, seal))
  site.append(await sign(a, { ...seal, round: 2 }))
  site.append(await sign(a, { ...seal, hash: 'short' }))
  site.append(await sign(a, { ...seal, match: 'f'.repeat(16) }))
  await bob.lock(id, JAB)
  assert.equal(site.moves(id, 'show').length, 0)
  assert.equal((await ann.lock(id, JAB)).phase, 'show')
})

test('close to the deadline, cards stay sealed: they could come after a late', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  await ann.lock(id, JAB)
  site.time += TURN - 5 * SECOND
  let late
  site.before = async ({ data }) => {
    if (data?.kind !== 'seal' || late) return
    late = true
    site.time += 6 * SECOND
    await ann.sync(id) // learns the time of the site
    await ann.sync(id)
  }
  await assert.rejects(bob.lock(id, KICK), /without these cards/)
  assert.ok(!JSON.stringify(site.rows).includes('kick'))
})

test('locks at any moment: cards are never public before the rival is bound, and both boards count', async () => {
  const run = async n => {
    const site = createSite()
    const { ann, bob, id } = await pair(site)
    if (n > 3) site.before = site.after = () => new Promise(resolve => setTimeout(resolve, Math.random() * 4))
    const tabs = [ann, bob, newPlayer(site, ann.store), newPlayer(site, bob.store)]
    const hands = [JAB, KICK, KICK, JAB]
    for (let round = 1; round <= 3; round++) {
      await Promise.allSettled(tabs.map((tab, i) => tab.lock(id, hands[i], '', { round })))
      for (const tab of tabs) await tab.sync(id)
    }
    const m = await state(site, id)
    assert.deepEqual([m.round, m.boards.a.length, m.boards.b.length], [4, 3, 3])
    for (const show of site.rows.filter(row => row.data.kind === 'show')) {
      const binds = ({ data, createdAt }) =>
        createdAt < show.createdAt && data.seat !== show.data.seat && data.round === show.data.round
      assert.ok(site.rows.some(row => ['seal', 'show'].includes(row.data.kind) && binds(row)))
      assert.ok(
        site.moves(id, 'seal').some(row => row.data.round === show.data.round && row.createdAt < show.createdAt),
      )
    }
  }
  await Promise.all(Array.from({ length: 30 }, (_, n) => run(n)))
})

test('two locks at the same moment are two seals', async () => {
  const site = createSite()
  const { ann, bob, id } = await pair(site)
  let sealing = 0
  let go
  const both = new Promise(resolve => (go = resolve))
  site.before = async ({ data }) => {
    if (data?.kind !== 'seal') return
    if (++sealing === 2) go()
    await both
  }
  await Promise.all([ann.lock(id, JAB), bob.lock(id, KICK)])
  await ann.sync(id)
  assert.equal((await bob.sync(id)).round, 2)
  assert.deepEqual([site.moves(id, 'seal').length, site.moves(id, 'show').length >= 2], [2, true])
})

test('cards that no reader could take are refused like other bad cards', async () => {
  const site = createSite()
  const { ann, id } = await pair(site)
  for (const cards of [JSON.parse('['.repeat(200_000) + ']'.repeat(200_000)), [{ at: 'x'.repeat(9000) }]])
    await assert.rejects(ann.lock(id, cards), { name: 'BadCard', message: /too long or nested/ })
})

/** What a stranger with an own client posts. */
const stranger = async (site, name = 'Eve') => {
  const me = await createIdentity()
  const post = async data => site.append(await sign(me, data))
  return {
    ...me,
    post,
    open: (match, more) =>
      post({
        match,
        kind: 'open',
        at: site.time,
        name,
        key: me.key,
        rules: VERSION,
        turn: TURN / 1000,
        room: '',
        ...more,
      }),
    join: (match, more) => post({ match, kind: 'join', name, key: me.key, ...more }),
  }
}
const newId = () => Math.random().toString(16).slice(2).padEnd(16, '0').slice(0, 16)

test('a forged join in the name of a player neither seats them nor keeps them out', async () => {
  const site = createSite()
  const [host, friend] = [await stranger(site, 'Host'), await stranger(site, 'Friend')]
  const id = newId()
  await host.open(id)
  const store = memoryStore()
  const me = await createIdentity()
  await store.set('identity', me)
  let once
  site.before = async ({ data }) => {
    if (once || data?.kind !== 'join') return
    once = true
    await host.join(id, { seat: 'a', name: 'Honest', key: me.key })
    await friend.join(id)
  }
  const honest = newPlayer(site, store)
  const got = await honest.start({ name: 'Honest' })
  assert.notEqual(got, id)
  assert.equal((await state(site, id)).b.name, 'Friend')
  assert.equal(await honest.seat(got), 'a')
})

test('a stranger cannot take the place of a friend in a room', async () => {
  const site = createSite()
  const [host, friend, eve] = [newPlayer(site), newPlayer(site), await stranger(site)]
  const room = 'our very long secret 8371'
  const id = await host.start({ name: 'Host', room })
  const { door } = site.moves(id, 'open')[0].data
  await eve.join(id)
  await eve.join(id, { pass: door })
  assert.equal((await host.sync(id)).status, 'waiting')
  assert.equal(await friend.start({ name: 'Friend', room }), id)
  await eve.join(id, { pass: site.moves(id, 'join').at(-1).data.pass }) // it is public now, and too late
  assert.equal((await host.sync(id)).b.name, 'Friend')
})

test('giving up a wait never loses a match that has just begun', async () => {
  for (const way of ['quit', 'cancel']) {
    const site = createSite()
    const [host, eve] = [newPlayer(site), await stranger(site)]
    const id = await host.start({ name: 'Host' })
    let once
    site.before = async ({ method }) => {
      if (once || method !== 'POST') return
      once = true
      await eve.join(id)
    }
    assert.equal((await host[way](id)).status, 'live')
    assert.equal((await host.cancel(id)).status, 'live', 'cancel leaves a live match alone')
    assert.equal((await host.quit(id)).winner, 'b')
  }
})

test('a move that lands while a look is on its way is not overlooked', async t => {
  const site = createSite()
  t.mock.method(Date, 'now', () => site.time)
  const [host, eve] = [newPlayer(site), await stranger(site)]
  const id = await host.start({ name: 'Host' })
  site.time = site.rows[0].createdAt + WAIT - 200
  site.read = async () => {
    site.read = async () => {}
    await eve.join(id)
    site.time += 600_000 // and then the device slept
  }
  assert.equal((await host.sync(id)).status, 'waiting', 'the time of the question counts, not that of the answer')
  assert.equal((await host.sync(id)).status, 'live')
})

test('watch looks twice before it believes that time is over', async () => {
  const site = createSite()
  const { ann, id } = await pair(site)
  const live = await ann.sync(id)
  const over = { ...live, status: 'done', phase: null, reason: 'both fighters left the ring' }
  const follows = async states => {
    const seen = []
    const read = async () => states.shift()
    const bell = createBell()
    await follow({ id, read, now: () => 0, bell, every: 1, onChange: m => seen.push(m.reason ?? m.status) })
    return seen
  }
  const won = { ...over, reason: 'forfeit' }
  assert.deepEqual(await follows([over, live, won]), ['live', 'forfeit'])
  assert.deepEqual(await follows([live, over, over]), ['live', over.reason])
  assert.deepEqual(await follows([over, live, over, live, won]), ['live', 'forfeit'], 'every time, not only once')
  assert.deepEqual(await follows([won]), ['forfeit'])
})

test('strangers cannot hide a waiting match behind others', async () => {
  const room = 'cheese-abcdefgh23456789'
  const wrong = { room: protocol.roomId(room), door: '0'.repeat(64) }
  const floods = {
    'false doors after the host': [room, 0, 70, wrong],
    'false doors before the host': [room, 9, 0, wrong],
    'other rules in the room': [room, 0, 70, { ...wrong, rules: VERSION - 1 }],
    'other rules in the queue': ['', 0, 70, { rules: VERSION - 1 }],
  }
  for (const [name, [where, before, after, more]] of Object.entries(floods)) {
    const site = createSite()
    const eve = await stranger(site)
    const flood = async count => {
      for (let i = 0; i < count; i++) await eve.open(newId(), more)
    }
    await flood(before)
    const id = await newPlayer(site).start({ name: 'Host', room: where })
    await flood(after)
    assert.equal(await newPlayer(site).start({ name: 'Friend', room: where }), id, name)
    assert.equal(site.rows.filter(row => row.data.kind === 'join').length, 1, name)
  }
})

test('when the newest open matches are over, older ones get their turn', async () => {
  const site = createSite()
  const eve = await stranger(site)
  const id = await newPlayer(site).start({ name: 'Host' })
  for (let i = 0; i < 25; i++) {
    const match = newId()
    await eve.open(match)
    await eve.post({ match, kind: 'close', seat: 'a' })
  }
  assert.equal(await newPlayer(site).start({ name: 'Guest' }), id)
})

test('the moves of a player mean nothing on a copy of the site', async () => {
  const [site, copy] = [createSite(), createSite({ origin: 'https://copy.test' })]
  const victim = newPlayer(site)
  const id = await victim.start({ name: 'Victim' })
  await victim.cancel(id)
  copy.append(site.rows[0].data)
  const guest = newPlayer(copy)
  assert.notEqual(await guest.start({ name: 'Guest' }), id)
  await assert.rejects(guest.sync(id), { code: 'missing' })
})

test('strangers cannot make an honest player work without end', async () => {
  const count = site => {
    const cost = { gets: 0, posts: 0 }
    site.before = async ({ method }) => void (method === 'POST' ? cost.posts++ : cost.gets++)
    return cost
  }
  const forged = createSite()
  const { key } = await createIdentity()
  for (let i = 0; i < 300; i++)
    forged.append({ match: newId(), kind: 'open', at: forged.time, room: '', rules: VERSION, key })
  let cost = count(forged)
  await newPlayer(forged).start({ name: 'Host' })
  assert.ok(cost.gets < 10, `${cost.gets} reads for unsigned opens`)

  const taken = createSite()
  const [eve, fay] = [await stranger(taken), await stranger(taken)]
  const flood = async () => {
    for (let i = 0; i < 25; i++) {
      const id = newId()
      await eve.open(id)
      await fay.join(id)
    }
  }
  await flood()
  cost = count(taken)
  taken.after = flood // and again, right after the own open
  await newPlayer(taken).start({ name: 'Host' })
  assert.equal(cost.posts, 1)
  assert.ok(cost.gets <= 32, `${cost.gets} reads for matches that are on already`)

  const stolen = createSite()
  const [gil, hal] = [await stranger(stolen), await stranger(stolen)]
  await gil.open(newId())
  let posts = 0
  stolen.before = async ({ method, data }) => {
    if (method !== 'POST') return
    if (++posts > 60) throw Object.assign(new Error('without end'), { status: 400 })
    if (data.kind !== 'join') return
    await hal.join(data.match)
    await gil.open(newId())
  }
  await newPlayer(stolen).start({ name: 'Host' })
  assert.ok(posts <= 25, `${posts} moves while others are always faster`)
})

test('a show that has to wait too long becomes a seal, so its cards stay secret', async t => {
  const site = createSite()
  t.mock.method(Date, 'now', () => site.time)
  const eve = await stranger(site)
  const id = newId()
  await eve.open(id)
  const slow = site.ledger(async ms => void (site.time += ms))
  const host = createPlayer({ ledger: slow, store: memoryStore() })
  assert.equal(await host.start({ name: 'Host' }), id)
  await eve.post({ match: id, kind: 'seal', seat: 'a', round: 1, hash: 'e'.repeat(64) })
  site.time = site.moves(id, 'join')[0].createdAt + TURN - 20 * SECOND
  let once
  site.before = async ({ data }) => {
    if (once || data?.kind !== 'show') return
    once = true
    return site.answer({ error: { message: 'slow down' } }, 429, { 'Retry-After': '60' })
  }
  await host.lock(id, JAB)
  // The seal binds both, so the show may follow. What matters is that nothing was shown after the deadline alone.
  const [seal] = site.moves(id, 'seal').filter(row => row.data.seat === 'b')
  assert.ok(seal && site.moves(id, 'show').every(row => row.createdAt > seal.createdAt))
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
