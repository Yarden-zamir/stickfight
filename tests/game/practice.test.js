import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { improvise, runRound } from '../../src/engine/index.js'
import { createPlayer } from '../../src/game/player.js'
import { createPractice, turnOf } from '../../src/game/practice.js'
import { report } from '../../src/game/report.js'
import { openSource } from '../../src/game/source.js'
import { RINGS, seeded } from '../engine/helpers.js'
import { createSite, memoryStore } from '../site.js'

const JAB = [{ at: 'A2', move: 'jab', out: 'right' }]

test('practice: six rounds against the house, and a reload in between', async () => {
  for (let n = 0; n < 10; n++) {
    const store = memoryStore()
    const id = await createPractice({ store }).start({ name: 'Ann', color: '#ff4d6d' })
    assert.match(id, /^local-[0-9a-f]{16}$/)
    for (let round = 1; round <= 6; round++) {
      const practice = createPractice({ store })
      const m = await practice.sync(id)
      assert.deepEqual([m.match, m.status, m.round, m.b.name, m.deadline], [id, 'live', round, 'House Rat', null])
      const after = await practice.lock(id, improvise(m.boards.a, round, Math.random), 'hi', { round })
      assert.equal(after.rounds.length, round)
      assert.ok(after.rounds.at(-1).decks.b.length >= 3 * round, 'the house plays legal cards')
    }
    assert.equal((await createPractice({ store }).sync(id)).status, 'done')
  }
})

test('a broken save of another match does not stop this one', async () => {
  for (const broken of [{}, { rows: null }, { rows: [] }, { rows: [null] }, { rows: [{}] }, 'junk']) {
    const store = memoryStore()
    const practice = createPractice({ store })
    const other = await practice.start({ name: 'Ann' })
    const id = await practice.start({ name: 'Ann' })
    await store.set(other, broken)
    await practice.lock(id, JAB)
    assert.equal((await practice.lock(id, [])).rounds.length, 2, JSON.stringify(broken))
  }
})

test('the house does not know the cards that the player lays now', async () => {
  const hands = await Promise.all(
    [JAB, [{ at: 'A2', move: 'grab', out: 'right' }]].map(async cards => {
      const practice = createPractice({ store: memoryStore(), random: seeded(4) })
      const id = await practice.start({ name: 'Ann' })
      return (await practice.lock(id, cards)).boards.b
    }),
  )
  assert.deepEqual(hands[0], hands[1])
})

test('the house beats an empty board, mostly beats random cards, and can be beaten', async () => {
  const random = seeded(9)
  const wins = { empty: 0, random: 0, designed: 0 }
  for (let n = 0; n < 40; n++)
    for (const kind of Object.keys(wins)) {
      const practice = createPractice({ store: memoryStore(), random }) // a house that remembers nothing
      const id = await practice.start({ name: 'Ann' })
      for (let round = 1; round <= 6; round++) {
        const { boards } = await practice.sync(id)
        const hands = { empty: [], random: improvise(boards.a, round, random), designed: RINGS.brawl[round - 1] }
        await practice.lock(id, hands[kind])
      }
      wins[kind] += (await practice.sync(id)).winner === 'a'
    }
  assert.ok(wins.empty <= 4, `an empty board wins ${wins.empty} of 40`)
  assert.ok(wins.random >= 1 && wins.random <= 20, `random cards win ${wins.random} of 40`)
  assert.ok(wins.designed >= 20, `a designed ring wins ${wins.designed} of 40`)
})

test('the house remembers a ring that beat it', async () => {
  const random = seeded(12)
  const store = memoryStore()
  const wins = { first: 0, again: 0 }
  const fight = async (store, plan) => {
    const practice = createPractice({ store, random })
    const id = await practice.start({ name: 'Ann' })
    for (const hand of plan) await practice.lock(id, hand)
    return (await practice.sync(id)).winner === 'a'
  }
  while (!(await fight(store, RINGS.brawl)));
  for (let n = 0; n < 20; n++) {
    wins.first += await fight(memoryStore(), RINGS.brawl)
    const reordered = RINGS.brawl.map(hand => hand.toReversed())
    wins.again += await fight(memoryStore(new Map(store.entries)), reordered)
  }
  assert.ok(wins.first >= 10, `new to it, the ring wins ${wins.first} of 20`)
  assert.ok(wins.again <= 5, `known to it, the ring wins ${wins.again} of 20`)
})

test('practice: refusals, quit, watch, and only the last matches are kept', async () => {
  const store = memoryStore()
  const practice = createPractice({ store })
  const id = await practice.start({ name: 'Ann' })
  await assert.rejects(practice.lock(id, [{ at: 'Z1' }]), { name: 'BadCard' })
  await assert.rejects(practice.lock(id, [], '', { round: 2 }), /round 2/)
  await assert.rejects(practice.sync('local-none'), { code: 'missing' })
  const seen = []
  const watching = practice.watch(id, m => seen.push(m.round), { every: 60_000 })
  await practice.lock(id, JAB)
  await practice.quit(id)
  assert.equal((await watching).winner, 'b')
  assert.equal(await practice.seat(id), 'a')
  for (let n = 0; n < 100; n++) await practice.start({ name: 'Ann' })
  assert.equal(await practice.seat(id), null)
  assert.equal(store.entries.size, 101)
  assert.equal((await practice.games()).length, 100)
})

test('two players on one device: nobody sees a hand before both are locked, and the turns alternate', async () => {
  const store = memoryStore()
  const id = await createPractice({ store }).start({ name: 'Ann', rival: { name: 'Bob', color: '#3ec6ff' } })
  const turns = []
  for (let round = 1; round <= 6; round++)
    for (const half of [1, 2]) {
      const practice = createPractice({ store }) // a reload before every turn
      const before = await practice.sync(id)
      const seat = await practice.seat(id)
      assert.deepEqual([before.house, before.couch, before.b.name, seat], [undefined, true, 'Bob', turnOf(before)])
      turns.push(seat)
      const move = seat === 'a' ? 'sweep' : 'jab'
      await assert.rejects(practice.lock(id, [], '', { round, seat: seat === 'a' ? 'b' : 'a' }), /it is the turn of/)
      const after = await practice.lock(id, [{ at: 'A2', move, out: 'right' }], seat, { round, seat })
      assert.equal(after.rounds.length, half === 1 ? round - 1 : round)
      if (half === 1) assert.doesNotMatch(JSON.stringify(after), new RegExp(`"round":${round},"move":"${move}"`))
      if (half === 1) assert.equal(after.boards[seat].length, round - 1)
      else assert.deepEqual([after.rounds.at(-1).decks.a.at(-1).move, after.rounds.at(-1).taunts.b], ['sweep', 'b'])
    }
  assert.equal(turns.join(''), 'abbaabbaabba')
  assert.equal((await createPractice({ store }).sync(id)).status, 'done')
})

test('a game of this device stays in the list, also when it was played under the last rules', async () => {
  const store = memoryStore()
  const practice = createPractice({ store })
  const id = await practice.start({ name: 'Ann', rival: { name: 'Bob' } })
  await practice.lock(id, JAB)
  await practice.lock(id, JAB)
  await practice.quit(id)
  const game = await store.get(id)
  game.rows[0].data.rules = 3
  await store.set(id, game)
  const [match] = await createPractice({ store }).games()
  assert.deepEqual([match.match, match.status, match.reason, match.rounds.length], [id, 'done', 'forfeit', 1])
})

test('two players on one device: who gives up is who holds it', async () => {
  const practice = createPractice({ store: memoryStore() })
  const id = await practice.start({ name: 'Ann', rival: { name: 'Bob' } })
  await practice.lock(id, JAB)
  assert.equal((await practice.quit(id)).winner, 'a')
  await assert.rejects(practice.start({ name: 'Ann', rival: { name: 'B' } }), /2 to 24/)
})

test('report: the recorded words', () => {
  for (const { seat, round, want } of JSON.parse(readFileSync(new URL('../golden/reports.json', import.meta.url)))) {
    const { beats } = runRound(round.decks.a, round.decks.b, round.round, { explain: true, version: 4 })
    assert.deepEqual(report({ rounds: [{ ...round, beats }] }, seat), want)
  }
  assert.equal(report({ rounds: [] }, 'a'), null)
})

test('source: practice, then the archive, then the ledger', async () => {
  const site = createSite()
  const ledger = site.ledger()
  const player = createPlayer({ ledger, store: memoryStore() })
  const practice = createPractice({ store: memoryStore() })
  const id = await player.start({ name: 'Ann' })
  const local = await practice.start({ name: 'Ann' })
  let down = 2
  const fetch = async url => {
    if (url === '/matches/demobrie.json') {
      if (down-- > 0) throw new TypeError('connection lost')
      return Response.json({ match: 'demobrie', status: 'done' })
    }
    if (url === '/matches/index.json') return Response.json({ matches: [], champions: [], demos: [] })
    return url.includes('f')
      ? new Response('<html>', { headers: { 'Content-Type': 'text/html' } })
      : new Response('', { status: 404 })
  }
  for (const source of [openSource({ ledger, player, practice, fetch }), openSource({ ledger, practice, fetch })]) {
    down = 2
    const errors = []
    const watch = async match => {
      const stop = new AbortController()
      let first
      await source.watch(match, m => ((first = m), stop.abort()), {
        signal: stop.signal,
        every: 5,
        onError: e => errors.push(e),
      })
      return first
    }
    assert.equal((await watch(local)).house, true)
    assert.equal((await watch('demobrie')).match, 'demobrie')
    assert.equal(errors.length, 2)
    assert.equal((await watch(id)).status, 'waiting')
    assert.equal((await source.read(id)).match, id)
    for (const none of ['f'.repeat(16), 'nothing', 'index', '../secret', 'local-none'])
      await assert.rejects(source.read(none), { code: 'missing' }, none)
    await assert.rejects(
      source.watch('nothing', () => {}),
      { code: 'missing' },
    )
  }
})
