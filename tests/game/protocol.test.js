import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { before, test } from 'node:test'
import { VERSION } from '../../src/engine/index.js'
import { isSmall } from '../../src/game/canon.js'
import * as protocol from '../../src/game/protocol.js'

const { REVEAL, STALE, TURN, WAIT, canon, createIdentity, replay, sealHash, sha256 } = protocol
const SITE = 'https://cheese.test'
const sign = (me, data) => protocol.sign(me, data, SITE)
const verify = rows => protocol.verify(rows, SITE)
const MATCH = '0123456789abcdef'
const T0 = 1_800_000_000_000
const JAB = [{ at: 'A2', move: 'jab', out: 'right' }]
const other = seat => (seat === 'a' ? 'b' : 'a')
let ann, bob, eve

before(async () => {
  ;[ann, bob, eve] = await Promise.all([createIdentity(), createIdentity(), createIdentity()])
})

/** A list of moves under construction. `at` sets the time since the open. */
function game() {
  const g = {
    rows: [],
    time: T0,
    push(data, at) {
      g.time = at === undefined ? g.time + 1 : T0 + at
      g.rows.push({ id: `${g.rows.length}`, createdAt: g.time, data })
      return g
    },
    open: (more = {}) =>
      g.push(
        {
          match: MATCH,
          kind: 'open',
          at: T0,
          name: 'Ann',
          color: '#ff4d6d',
          key: ann.key,
          rules: VERSION,
          turn: TURN / 1000,
          room: '',
          ...more,
        },
        0,
      ),
    join: (more = {}, at) =>
      g.push({ match: MATCH, kind: 'join', name: 'Bob', color: '#3ec6ff', key: bob.key, ...more }, at),
    live: () => g.open().join(),
    hand: (seat, round, cards = JAB) => ({
      match: MATCH,
      seat,
      round,
      cards,
      taunt: `${seat}${round}`,
      salt: `s${seat}`,
    }),
    seal: (seat, round, cards, at) =>
      g.push({ match: MATCH, kind: 'seal', seat, round, hash: sealHash(g.hand(seat, round, cards)) }, at),
    show: (seat, round, cards, at) => g.push({ kind: 'show', ...g.hand(seat, round, cards) }, at),
    late: (seat, round, at) => g.push({ match: MATCH, kind: 'late', seat, round }, at),
    move: (kind, seat, at) => g.push({ match: MATCH, kind, seat }, at),
    round: (round, a, b) => g.seal('a', round, a).seal('b', round, b).show('a', round, a).show('b', round, b),
    state: (now = g.time - T0) => replay(g.rows, { now: T0 + now }),
  }
  return g
}

test('sha256 is SHA-256', () => {
  for (const text of ['', 'abc', 'é🧀', ...[55, 56, 63, 64, 65, 119, 120, 5000].map(n => 'x'.repeat(n))])
    assert.equal(sha256(text), createHash('sha256').update(text).digest('hex'))
})

test('canon sorts keys, has no spaces and refuses deep nesting', () => {
  assert.equal(
    canon({ b: [1, { d: null, c: 'é"' }], a: true, u: undefined }),
    '{"a":true,"b":[1,{"c":"é\\"","d":null}]}',
  )
  assert.throws(() => canon(JSON.parse('['.repeat(3000) + ']'.repeat(3000))), RangeError)
})

test('names, colors, rooms', () => {
  for (const name of ['Bo', 'Brie Larson', 'Zoë_7', '老鼠'])
    assert.ok(protocol.isName(name) && protocol.cleanName(name) === name)
  for (const name of ['', 'x', ' ab', 'ab ', 'a<b', 'House Rat', 'house rat', 'x'.repeat(25), null, 7, {}])
    assert.equal(protocol.isName(name), false)
  assert.equal(protocol.cleanName('<b>Ann</b> '), 'bAnnb')
  assert.equal(protocol.cleanName('house RAT'), 'Nameless')
  for (const name of [null, {}, [], 5, '', '🧀🧀']) assert.equal(protocol.cleanName(name), 'Nameless')
  for (const name of ['ㅤㅤ', 'ᅟᅠ', 'ﾠﾠ', 'Ann​Lee', 'Ann  Lee', 'Zoë'.normalize('NFD')])
    assert.equal(protocol.isName(name), false, JSON.stringify(name))
  for (const name of [
    'House  Rat',
    'Hоuse Rat',
    'ΗΟUSE RΑΤ',
    'H0use_R4t',
    'houserat',
    'Hóuse Rät',
    'Ｈｏｕｓｅ Ｒａｔ',
  ])
    assert.deepEqual([protocol.isName(name), protocol.cleanName(name)], [false, 'Nameless'], name)
  for (const name of ['House Rat II', 'House Rat 2', 'House-Rat.iv', 'Ⲏouse Rat', 'House Ꭱat', 'HOUSE RAТ ІІ'])
    assert.equal(protocol.isName(name), false, name)
  for (const name of ['House Rattler', 'Ratatouille', 'Mouse Rat', 'House Cat', 'Ратмир', 'Ann Lee'])
    assert.ok(protocol.isName(name), name)
  assert.equal(protocol.cleanName('  Ann\u200b \u3164  Lee '), 'Ann Lee')
  assert.equal(protocol.cleanTaunt('ㅤ<img src=x>\n\u202e  hey\u2066 '), 'img srcx hey')
  assert.equal(protocol.cleanColor('#123456'), '#418cd7')
  assert.equal(protocol.cleanColor('#000000'), '#cb4d4d')
  for (const color of [null, 'red', '#12345', {}, 'x'.repeat(9999)])
    assert.match(protocol.cleanColor(color), /^#[0-9a-f]{6}$/)
  assert.equal(protocol.roomId('  Cheese Club '), protocol.roomId('cheese club'))
  assert.match(protocol.roomId('x'), /^[0-9a-f]{16}$/)
  assert.equal(protocol.roomId('  '), '')
})

test('six rounds, then the most cheese wins', () => {
  const g = game().open()
  assert.equal(g.state().status, 'waiting')
  assert.equal(g.state().deadline, T0 + WAIT)
  g.join()
  assert.deepEqual([g.state().phase, g.state().a.ready, g.state().deadline], ['seal', false, g.time + TURN])
  for (let round = 1; round <= 6; round++) g.round(round, JAB, [{ at: 'A2', move: 'uppercut', out: 'left' }])
  const m = g.state()
  assert.equal(m.status, 'done')
  assert.equal(m.rounds.length, 6)
  assert.equal(m.boards.a.length, 6)
  assert.equal(m.rounds[0].decks.a.length, 1, 'a round keeps the board of its time')
  assert.deepEqual(m.rounds[0].taunts, { a: 'a1', b: 'b1' })
  assert.ok(m.rounds[0].beats[0].a.could, 'beats are explained')
  assert.equal(m.a.cheese + m.b.cheese + m.pot, 12 + m.rounds.reduce((sum, r) => sum + r.bonus, 0))
  assert.equal(m.ended, g.time)
  assert.ok(m.winner)
})

test('a draw puts its cheese in the pot, and a perfect tie is shared', () => {
  const g = game().live()
  g.round(1, [], []).round(2, [], [])
  const m = g.state()
  assert.equal(m.rounds[0].winner, null)
  assert.equal(m.pot, 2)
  for (let round = 3; round <= 6; round++) g.round(round, [], [])
  assert.deepEqual([g.state().winner, g.state().reason], [null, 'perfect tie, the cheese is shared'])
})

test('nobody shows before both seals are there, and nobody opens a copied seal', () => {
  const g = game().live().seal('a', 1).show('a', 1)
  assert.deepEqual(g.state().boards.a, [])
  const { hash } = g.rows[2].data
  g.push({ match: MATCH, kind: 'seal', seat: 'b', round: 1, hash })
  assert.equal(g.state().phase, 'show')
  g.show('a', 1)
  g.push({ kind: 'show', ...g.hand('a', 1), seat: 'b' })
  assert.deepEqual([g.state().b.ready, g.state().round], [false, 1])
  g.late('a', 1, REVEAL + 1000)
  assert.deepEqual([g.state().status, g.state().winner], ['done', 'a'])
})

test('the second player may show without a seal, and then only the first owes something', () => {
  const g = game().live().seal('a', 1).show('b', 1, [])
  const { phase, a, b, since, deadline, boards, seals } = g.state()
  assert.deepEqual([phase, a.ready, b.ready, since, deadline], ['show', false, true, g.time, g.time + REVEAL])
  assert.deepEqual(boards, { a: [], b: [] })
  assert.equal(seals.b, sealHash(g.hand('b', 1, [])))
  const shownAt = g.time - T0
  g.show('b', 1, JAB).seal('b', 1, JAB) // the first one counts
  assert.deepEqual(g.state(), { ...g.state(), since, deadline })
  assert.equal(g.late('b', 1, shownAt + REVEAL - 1).state().status, 'live')
  const open = g.show('a', 1).state()
  assert.deepEqual([open.round, open.phase, open.boards.a.length, open.boards.b.length], [2, 'seal', 1, 0])

  const silent = game().live().seal('a', 1).show('b', 1)
  silent.late('a', 1, 2 + REVEAL).late('b', 1, 3 + REVEAL)
  assert.deepEqual([silent.state().winner, silent.state().reason], ['b', 'opponent did not show the sealed cards'])
})

test('a show without a seal does not count before the rival is bound to this round', () => {
  const early = game().live().show('b', 1)
  assert.deepEqual([early.state().phase, early.state().b.ready, early.state().since], ['seal', false, T0 + 1])
  assert.equal(early.seal('a', 1).state().phase, 'seal')
  assert.equal(early.show('b', 2).state().phase, 'seal')
  assert.equal(early.seal('b', 1).show('b', 1).show('a', 1).state().round, 2, 'b can still play')
  assert.equal(game().live().seal('b', 1).show('b', 1).state().phase, 'seal', 'the own seal binds nobody else')
})

test('no move of a round counts while the match waits for a rival', () => {
  const waiting = game().open().state()
  for (const seat of ['a', 'b'])
    for (const kind of ['show', 'seal', 'late'])
      assert.deepEqual(game().open()[kind](seat, 1, undefined, 0).state(), waiting)
})

test('a show after a late does not count, and does not hurt either', () => {
  const g = game()
    .live()
    .seal('a', 1)
    .late('a', 1, 1 + TURN)
  const before = g.state()
  g.show('b', 1)
  assert.deepEqual(g.state(), before)
  assert.deepEqual([g.show('a', 1).state().round, g.state().boards.b.length], [2, 0])
  const inTime = game()
    .live()
    .seal('a', 1)
    .show('b', 1, JAB, 1 + TURN)
    .late('a', 1)
  assert.deepEqual([inTime.state().phase, inTime.state().b.ready], ['show', true], 'the deadline alone ends nothing')
})

test('a direct show with cards that break a rule counts as no cards', () => {
  const m = game()
    .live()
    .seal('a', 1)
    .show('b', 1, [{ at: 'Z9' }])
    .show('a', 1)
    .state()
  assert.deepEqual([m.round, m.boards.b], [2, []])
})

test('rows that are too deep or too big are dropped before anything reads them', async () => {
  const deep = JSON.parse('['.repeat(200_000) + ']'.repeat(200_000))
  const nest = depth => JSON.parse('['.repeat(depth) + ']'.repeat(depth))
  for (const value of [deep, 'x'.repeat(8193), Array(9000).fill(0), { ['k'.repeat(9000)]: 1 }, nest(18)])
    assert.equal(isSmall(value), false)
  for (const value of [nest(17), 'x'.repeat(8000), null, undefined, 1, { a: [{ b: '' }] }]) assert.ok(isSmall(value))
  const g = game().live().seal('a', 1)
  const before = g.state()
  for (const cards of [
    deep,
    [deep],
    [{ at: deep }],
    [{ at: 'A2', move: deep }],
    [{ at: 'A2', if: [{ test: deep, go: 'up' }] }],
    ['x'.repeat(1e6)],
  ])
    for (const kind of ['show', 'seal', 'open', 'join', 'late'])
      g.push({ ...g.hand('b', 1), kind, key: bob.key, cards })
  assert.deepEqual(g.state(), { ...before })
  assert.deepEqual(await verify(g.rows), [])
})

test('the first seal counts, and only its own cards open it', () => {
  const g = game().live().seal('a', 1).seal('a', 1, []).seal('b', 1).show('a', 1, [])
  assert.equal(g.state().a.ready, false)
  g.show('a', 1)
  assert.equal(g.state().a.ready, true)
})

test('sealed cards that break a rule count as no cards, not as a miss', () => {
  const g = game().live()
  for (let round = 1; round <= 3; round++) g.round(round, [{ at: 'Z9', move: 'cheat' }], JAB)
  assert.equal(g.state().status, 'live')
  assert.deepEqual(g.state().boards.a, [])
  assert.equal(g.state().boards.b.length, 3)
})

test('the open says how long a turn is, within bounds, and an old one that says nothing gave five minutes', () => {
  const time = turn => {
    const g = game().open({ turn }).join()
    return g.state().deadline - g.time
  }
  assert.deepEqual([time(60), time(900), time(undefined)], [60_000, 900_000, 300_000])
  for (const odd of [0, 59, 901, 90.5, '120', null, {}, Infinity]) assert.equal(time(odd), 300_000)
  const g = game().open({ turn: 60 }).join()
  const start = g.time - T0
  g.seal('a', 1)
  assert.equal(g.late('a', 1, start + 59_000).state().phase, 'seal')
  assert.equal(g.late('a', 1, start + 60_000).state().phase, 'show')
})

test('a match from before version 6 keeps the time that its players saw, whatever its open says', () => {
  const time = rules => {
    const g = game().open({ rules, turn: 60 }).join()
    return g.state().deadline - g.time
  }
  assert.deepEqual([3, 4, 5, 6].map(time), [300_000, 300_000, 300_000, 60_000])
})

test('late: not before the deadline, not by somebody who owes something, not against somebody who does not', () => {
  const start = 1 // the join
  const g = game()
    .live()
    .late('a', 1, start + TURN + 5)
  assert.equal(g.state().phase, 'seal', 'the sender has not sealed')
  assert.equal(
    game()
      .live()
      .seal('a', 1)
      .late('a', 1, start + TURN - 1)
      .state().phase,
    'seal',
    'too early',
  )
  assert.equal(
    game()
      .live()
      .seal('a', 1)
      .late('a', 2, start + TURN)
      .state().phase,
    'seal',
    'wrong round',
  )
  const passed = game()
    .live()
    .seal('a', 1)
    .late('a', 1, start + TURN)
  assert.deepEqual([passed.state().phase, passed.state().b.ready], ['show', true])
  passed.seal('b', 1).show('b', 1)
  assert.equal(passed.state().boards.b.length, 0, 'too late to seal')
  passed.show('a', 1)
  assert.deepEqual([passed.state().round, passed.state().boards.a.length], [2, 1])
})

test('everybody can see that a seat missed its last turn', () => {
  const g = game().live()
  g.seal('a', 1)
    .late('a', 1, 1 + TURN)
    .show('a', 1)
  const { round, a, b, rounds } = g.state()
  assert.deepEqual([round, a.missed, b.missed, rounds[0].decks.b.length], [2, 0, 1, 0])
  g.seal('a', 2).show('b', 2).show('a', 2)
  assert.equal(g.state().b.missed, 0, 'a played round forgives')
})

test('two passes in a row lose, a played round in between forgives', () => {
  const pass = (g, round) => {
    const at = g.time - T0
    return g.seal('a', round).late('a', round, at + TURN)
  }
  const g = game().live()
  pass(g, 1).show('a', 1)
  g.round(2)
  pass(g, 3).show('a', 3)
  assert.equal(g.state().status, 'live')
  pass(g, 4)
  assert.deepEqual([g.state().winner, g.state().reason], ['a', 'opponent missed two rounds in a row'])
})

test('quit loses, close never does', () => {
  assert.deepEqual(
    [game().live().move('quit', 'b').state().winner, game().live().move('quit', 'a').state().winner],
    ['a', 'b'],
  )
  assert.equal(game().open().move('quit', 'a').state().reason, 'cancelled')
  assert.equal(game().open().move('close', 'b').state().status, 'waiting')
  assert.equal(game().live().move('close', 'a').state().status, 'live')
  assert.equal(game().open().move('close', 'a').join().state().b, null, 'nobody joins a closed match')
})

test('time ends what everybody has left', () => {
  assert.equal(
    game()
      .open()
      .state(WAIT - 1).status,
    'waiting',
  )
  assert.deepEqual([game().open().state(WAIT).status, game().open().state(WAIT).reason], ['done', 'nobody came'])
  assert.equal(game().open().join({}, WAIT).state().b, null)
  assert.equal(
    game()
      .open()
      .join({}, WAIT - 1)
      .state().status,
    'live',
  )

  const nobody = game()
    .live()
    .state(STALE + 1)
  assert.deepEqual([nobody.status, nobody.winner, nobody.reason], ['done', null, 'both fighters left the ring'])
  const hides = game().live().seal('a', 1).seal('b', 1).show('a', 1)
  assert.equal(hides.state(STALE).status, 'live')
  const over = hides.state(STALE + 5)
  assert.deepEqual([over.winner, over.reason], ['a', 'opponent left the ring'], 'not showing saves nobody')
  hides.show('b', 1, JAB, STALE + 10)
  assert.equal(hides.state().winner, 'a', 'a move after the end changes nothing, whatever the reader thinks is now')
})

test('a match under other rules is not fought', () => {
  const m = game()
    .open({ rules: VERSION + 1 })
    .join()
    .state()
  assert.deepEqual([m.status, m.reason], ['done', 'the rules changed during this match'])
})

test('seats: a second join, the same key twice and a forged open change nothing', async () => {
  const signed = async g => ({
    ...g,
    rows: await Promise.all(
      g.rows.map(async row => {
        const { by, ...data } = row.data
        return { ...row, data: await sign(by ?? (data.kind === 'open' ? ann : bob), data) }
      }),
    ),
  })
  const g = game()
  g.push({ match: MATCH, kind: 'open', at: T0, name: 'Eve', key: ann.key, rules: VERSION, room: '', by: eve }, 0) // forged
  g.push({ match: MATCH, kind: 'open', at: T0, name: 'Ann', key: ann.key, rules: VERSION, room: '' })
  g.push({ match: MATCH, kind: 'open', at: T0, name: 'Eve', key: eve.key, rules: VERSION, room: '', by: eve })
  g.join({ key: ann.key, by: ann })
  g.join({ key: bob.key, by: eve }) // forged
  g.join().join({ name: 'Eve', key: eve.key, by: eve })
  g.move('quit', 'a').move('quit', 'b') // the first is signed by bob for seat a
  g.rows.at(-1).data.by = eve
  const { rows } = await signed(g)
  const kept = await verify(rows)
  assert.deepEqual(
    kept.map(row => row.data.kind),
    ['open', 'join'],
  )
  const m = replay(kept, { now: g.time })
  assert.deepEqual([m.a.name, m.b.key, m.status], ['Ann', bob.key, 'live'])
})

test('two fighters with the same name can be told apart', () => {
  const names = (a, b) => {
    const m = game().open({ name: a }).join({ name: b }).state()
    return [m.a.name, m.b.name]
  }
  assert.deepEqual(names('Brie', 'Brie'), ['Brie', 'Brie II'])
  assert.deepEqual(names('Brie Larceny', 'bRİe_Larceny'.normalize('NFC')), ['Brie Larceny', 'bRİe_Larceny II'])
  assert.deepEqual(names('Brie', 'Bri\u0435'), ['Brie', 'Bri\u0435 II'])
  assert.deepEqual(names('Brie', 'Brie II'), ['Brie', 'Brie II'])
  assert.deepEqual(names('Brie II', 'Brie II'), ['Brie II', 'Brie II II'])
  assert.deepEqual(names('', null), ['Nameless', 'Nameless II'])
  const long = 'A very long name indeed!'.replace('!', 'x')
  assert.ok(names(long, long)[1].endsWith(' II') && names(long, long)[1].length <= 24)
})

test('the second fighter always has another name', () => {
  for (const name of ['abcdefghijklmnopqrstu II', 'Ann II', 'abcdefghijklmnopqrst III', 'II', 'Ann III']) {
    const m = game().open({ name }).join({ name }).state()
    assert.notEqual(m.a.name, m.b.name)
    assert.ok(m.b.name.length <= 24 && /I$/.test(m.b.name), m.b.name)
  }
  const twins = [
    ['Pepe', 'Рере'],
    ['ANN', 'ᎪNN'],
    ['Milo', 'MiІo'],
    ['Bill', 'BiIl'],
    ['Max', 'Mах'],
    ['Vim', 'Ѵim'],
    ['Nena', 'Νena'],
    ['Cyd', 'Ⲥyd'],
  ]
  for (const [a, b] of twins) assert.match(game().open({ name: a }).join({ name: b }).state().b.name, / II$/, b)
  assert.equal(game().open({ name: 'Ann' }).join({ name: 'Bob' }).state().b.name, 'Bob')
})

test('a move counts only on the site that it was signed for', async () => {
  const other = 'https://copy.test'
  const data = game().open().rows[0].data
  const row = data => [{ id: '1', createdAt: T0, data }]
  const signed = await protocol.sign(ann, data, SITE)
  assert.deepEqual(Object.keys(signed), [...Object.keys(data), 'sig'], 'the row does not carry the site')
  assert.equal((await protocol.verify(row(signed), SITE)).length, 1)
  assert.deepEqual(await protocol.verify(row(signed), other), [])
  assert.deepEqual(await protocol.verify(row({ ...signed, site: SITE }), other), [])
  await assert.rejects(protocol.verify(row(signed)), TypeError)
  await assert.rejects(protocol.sign(ann, data), TypeError)
})

test('an open counts only around the time that it names, so nobody can post it again later', async () => {
  const signed = await sign(ann, game().open().rows[0].data)
  const at = async createdAt => (await verify([{ id: '1', createdAt, data: signed }])).length
  assert.deepEqual([await at(T0), await at(T0 + WAIT), await at(T0 - WAIT)], [1, 1, 1])
  assert.deepEqual([await at(T0 + WAIT + 1), await at(T0 - WAIT - 1)], [0, 0])
  for (const bad of [undefined, null, 'now', {}, `${T0}`]) assert.equal(game().open({ at: bad }).state(), null)
})

test('a seat signs only its own moves: nobody seats a rival, and no later row changes the past', async () => {
  const at = (row, i) => ({ id: `${i}`, createdAt: T0 + i, data: row })
  const open = { match: MATCH, kind: 'open', at: T0, name: 'Ann', key: ann.key, rules: VERSION, room: '' }
  const join = { match: MATCH, kind: 'join', name: 'Bob', key: bob.key }
  const rows = await Promise.all([
    sign(ann, open),
    sign(ann, { ...join, seat: 'a', name: 'Victim' }), // the key of somebody who is not here
    sign(ann, { ...join, seat: 'a', name: 'Victim', key: eve.key }),
    sign(bob, { match: MATCH, kind: 'quit', seat: 'b' }), // before b has joined
    sign(bob, join),
    ...['join', 'open', 'win', '__proto__', '', null].flatMap(kind => [
      sign(ann, { ...join, seat: 'a', key: eve.key, kind }),
      sign(bob, { ...join, seat: 'b', key: eve.key, kind }),
    ]),
    sign(eve, { ...join, key: eve.key }),
    sign(bob, { match: MATCH, kind: 'quit', seat: 'b' }),
    sign(ann, { match: MATCH, kind: 'quit', seat: 'a' }),
  ])
  const all = rows.map(at)
  const kept = await verify(all)
  assert.deepEqual(
    kept.map(row => row.data.kind),
    ['open', 'join', 'quit', 'quit'],
  )
  let before = []
  for (let n = 1; n <= all.length; n++) {
    const now = await verify(all.slice(0, n))
    assert.deepEqual(now.slice(0, before.length), before, 'what was kept stays')
    before = now
    const m = replay(now, { now: T0 + n })
    assert.deepEqual([m.a.key, m.b?.key], [ann.key, n > 4 ? bob.key : undefined])
  }
  assert.deepEqual([replay(kept).winner, replay(kept).b.name], ['a', 'Bob'])
})

test('a room lets in only who knows its name', async () => {
  const room = protocol.roomId('Cellar 12')
  const door = protocol.roomDoor(MATCH, 'Cellar 12')
  const enter = pass => game().open({ room, door }).join({ pass }).state().status
  assert.equal(enter(protocol.roomPass(MATCH, ' cellar 12 ')), 'live')
  for (const pass of [
    undefined,
    null,
    '',
    room,
    door,
    protocol.roomPass(MATCH, 'Cellar 13'),
    protocol.roomPass('f'.repeat(16), 'Cellar 12'),
  ])
    assert.equal(enter(pass), 'waiting')
  for (const bad of [undefined, '', 'x', 7]) assert.equal(game().open({ room, door: bad }).state(), null)
  assert.notEqual(door, protocol.roomDoor('f'.repeat(16), 'Cellar 12'))
  const rows = await Promise.all([
    sign(ann, { ...game().open({ room, door }).rows[0].data }),
    sign(eve, { match: MATCH, kind: 'join', key: eve.key, pass: door }),
    sign(bob, { match: MATCH, kind: 'join', key: bob.key, pass: protocol.roomPass(MATCH, 'Cellar 12') }),
  ])
  const m = replay(await verify(rows.map((data, i) => ({ id: `${i}`, createdAt: T0 + i, data }))))
  assert.equal(m.b.key, bob.key, 'the first who may, not the first who tries')
})

test('names of cards lose what nobody can see', () => {
  const card = name => [{ at: 'A2', move: 'jab', out: 'right', name }]
  const m = game().live().round(1, card('Big\u3164  one\u202e'), card('\u3164\u3164')).state()
  assert.deepEqual([m.boards.a[0].name, 'name' in m.boards.b[0]], ['Big one', false])
})

test('moves of another match, and moves of a finished one, change nothing', async () => {
  const g = game().live()
  const foreign = await sign(bob, { match: 'f'.repeat(16), kind: 'quit', seat: 'b' })
  const rows = await Promise.all(g.rows.map(async (row, i) => ({ ...row, data: await sign([ann, bob][i], row.data) })))
  const moved = [
    ...rows,
    { id: 'x', createdAt: g.time + 1, data: foreign },
    { id: 'y', createdAt: g.time + 2, data: { ...foreign, match: MATCH } },
  ]
  assert.equal(replay(await verify(moved), { now: g.time }).status, 'live')
  assert.equal(replay(moved.slice(0, 3), { now: g.time }).status, 'live')
  assert.equal(game().live().move('quit', 'b').move('quit', 'a').state().winner, 'a')
})

const JUNK = [
  null,
  undefined,
  true,
  0,
  -1,
  1.5,
  NaN,
  1e308,
  '',
  'a',
  'b',
  'open',
  '__proto__',
  'constructor',
  '\ud800',
  '🧀'.repeat(2000),
  [],
  {},
  [[]],
  { toString: 1, valueOf: 1 },
  JSON.parse('{"__proto__":{"kind":"quit"}}'),
  JSON.parse('['.repeat(4000) + ']'.repeat(4000)),
]

test('junk rows never throw and never stop a match', async () => {
  const g = game().live().seal('a', 1).seal('b', 1).show('a', 1)
  const honest = g.show('b', 1).state()
  const signed = await Promise.all(
    g.rows.map(async (row, i) => ({ ...row, data: await sign([ann, bob, ann, bob, ann, bob][i], row.data) })),
  )
  const junk = []
  for (const value of JUNK) {
    junk.push(value, { createdAt: value, data: value }, { createdAt: T0 + 1.5, data: value })
    for (const row of signed)
      for (const field of [...Object.keys(row.data), 'extra']) {
        if (value === undefined || value === row.data[field]) continue // a perfect copy is not junk
        const data = { ...row.data, [field]: value }
        junk.push({ id: 'j', createdAt: row.createdAt - 0.5, data }, { id: 'k', createdAt: row.createdAt + 0.5, data })
      }
  }
  assert.deepEqual(replay(await verify([...junk, ...signed]), { now: g.time }), honest)
  // Without signatures the junk may count, but it still must not throw.
  for (const row of junk) replay([signed[0], row, ...signed.slice(1)], { now: g.time })
  replay(junk, { now: g.time })
  for (const value of JUNK) {
    replay(value, { now: value })
    await verify(value)
  }
  assert.equal(replay([], {}), null)
})

test('a signed show with junk cards never throws and does not stop the round', () => {
  for (const cards of JUNK) {
    const g = game().live()
    const hand = { match: MATCH, seat: 'a', round: 1, cards, taunt: cards, salt: cards }
    let hash = 'e'.repeat(64)
    try {
      hash = sealHash(hand)
    } catch {}
    g.push({ match: MATCH, kind: 'seal', seat: 'a', round: 1, hash })
      .seal('b', 1)
      .push({ kind: 'show', ...hand })
      .show('b', 1)
    const m = g.state()
    assert.ok(m.round === 2 || (m.phase === 'show' && m.b.ready), 'fought, or b can claim the match')
    assert.deepEqual(m.boards.a, [])
  }
})

test('random orders of valid moves never throw, and always give the same match', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let n = 0; n < 150; n++) {
    const g = game().live()
    for (let i = 0; i < 40; i++) {
      const seat = random() < 0.5 ? 'a' : 'b'
      const round = random() < 0.9 ? g.state().round : 1 + Math.floor(random() * 6)
      const kind = ['seal', 'seal', 'show', 'show', 'late'][Math.floor(random() * 5)]
      const later = g.time - T0 + 1 + Math.floor(random() ** 4 * STALE)
      if (kind === 'late') g.late(seat, round, later)
      else g[kind](seat, round, JAB, later)
    }
    const m = g.state()
    assert.deepEqual(m, replay([...g.rows].reverse(), { now: g.time }))
    assert.ok(m.status !== 'done' || m.ended <= g.time)
    if (m.winner && m.reason !== 'forfeit') assert.ok(m[m.winner].key !== m[other(m.winner)].key)
  }
})
