import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanCards, exits, runRound } from '../../src/engine/index.js'
import { persist } from '../../src/web/play/delivery.js'
import { createDraft } from '../../src/web/play/draft.js'
import { analyse, notes } from '../../src/web/play/insight.js'
import { COMPARE, FIELDS, PRESETS, nameOf, read, say, start, write } from '../../src/web/play/question.js'
import { explainBy, explainLaid, laidFace } from '../../src/web/play/panel.js'
import { duels, track, wheel } from '../../src/web/play/scoreboard.js'
import * as readout from '../../src/web/play/readout.js'
import { simulated, verdict } from '../../src/web/play/verdict.js'
import { RULES, about } from '../../src/web/play/words.js'

const row = (...moves) => moves.map((move, i) => ({ at: 'ABCD'[i] + 2, move, out: 'right' }))
const gateWith = text => [{ at: 'A2', if: [{ test: text, go: 'right' }], else: 'down' }]

test('four taps on cards make a legal, connected board', () => {
  const draft = createDraft({ round: 1 })
  for (const move of ['jump_kick', 'gate', 'sweep', 'uppercut', 'jab'])
    assert.equal(draft.lay(draft.suggest(), move), '')
  assert.equal(cleanCards(draft.cards, 1).length, 5)
  assert.equal(draft.left, 0)
  assert.equal(analyse(draft.board).idle.length, 0)
  assert.match(draft.lay('D3', 'jab'), /All 4 cards/)
})

test('a round has one free gate, and old cards only change by covering them', () => {
  const laid = row('jab', 'kick').map(card => ({ ...card, round: 1 }))
  const draft = createDraft({ round: 2, laid })
  assert.equal(draft.lay('A2', 'gate'), '')
  assert.match(draft.lay('C2', 'gate'), /one free gate a round/)
  assert.equal(draft.left, 3, 'it costs no card')
  assert.match(draft.turn('B2', 'out', 'up'), /earlier rounds/)
  assert.equal(draft.lay('B2', 'grab'), '')
  assert.equal(draft.top('B2').move, 'grab')
  cleanCards(draft.cards, 2)
})

test('a gate never takes the place of a move, and a move can take the place of the gate', () => {
  const draft = createDraft({ round: 2 })
  draft.lay('A2', 'jab')
  draft.lay('B2', 'kick')
  draft.lay('C2', 'sweep')
  assert.match(draft.lay('D2', 'grab'), /All 3 cards/)
  assert.equal(draft.lay('D2', 'gate'), '')
  assert.match(draft.lay('D2', 'grab'), /All 3 cards/, 'a fourth move in place of the gate')
  assert.equal(draft.lay('B2', 'grab'), '')
  assert.equal(draft.takeBack('A2'), '')
  assert.equal(draft.lay('D2', 'dash'), '')
  assert.deepEqual([draft.left, draft.gate], [0, undefined])
})

test('a rule card says what a card does, where it leads, and whether it is locked', () => {
  const laid = [{ at: 'A2', move: 'jab', out: 'right', round: 1 }]
  const draft = createDraft({ round: 2, laid })
  draft.lay('B2', 'gate')
  const [old, gate] = draft.board
  const about = (card, mine = true) => explainLaid({ card, draft, round: 2, mine })
  assert.equal(about(old).title, 'Jab Flurry')
  assert.match(about(old).html, /to B2, Gate.*Locked since round 1/s)
  assert.match(about(gate).html, /<u>Y<.*<u>N<.*You can move, change or take it back/s)
  assert.doesNotMatch(about(old, false).html, /Locked|New\./)
})

test('a card says what it does under the rules that the match began with', t => {
  t.after(() => explainBy())
  explainBy(4)
  assert.match(about('fondue').facts, /^40 damage, reaches 2 tiles/)
  assert.match(laidFace({ at: 'A2', move: 'fondue', out: 'right' }), /<b>40<\/b>/)
  explainBy()
  assert.match(about('fondue').facts, /^24 damage, reaches everywhere/)
  assert.match(laidFace({ at: 'A2', move: 'fondue', out: 'right' }), /<b>24<\/b>/)
})

test('undo takes back every kind of change, one at a time', () => {
  const draft = createDraft({ round: 1 })
  const steps = [
    () => draft.lay('A2', 'gate'),
    () => draft.turn('A2', 'else', 'up'),
    () => draft.addQuestion('A2', 'beat >= 13'),
    () => draft.ask('A2', 0, 'visits == 0'),
    () => draft.lay('B2', 'jab'),
    () => draft.turn('B2', 'miss', 'down'),
    () => draft.spin('B2'),
    () => draft.carry('B2', 'C1'),
    () => draft.takeBack('A2'),
  ]
  const seen = steps.map(step => (step(), JSON.stringify(draft.cards)))
  assert.equal(new Set(seen).size, steps.length)
  for (let i = steps.length - 1; i > 0; i--) {
    draft.undo()
    assert.equal(JSON.stringify(draft.cards), seen[i - 1])
  }
  draft.undo()
  assert.deepEqual(draft.cards, [])
  assert.equal(draft.canUndo, false)
})

test('every field and operator that the rules know can be asked, and survives reading and writing', () => {
  assert.deepEqual(Object.keys(FIELDS).sort(), Object.keys(RULES.fields).sort())
  assert.deepEqual(Object.keys(COMPARE).sort(), [...RULES.operators].sort())
  for (const field of Object.keys(FIELDS))
    for (const op of FIELDS[field].type === 'number' ? RULES.operators : ['==', '!=', 'in']) {
      const text = write({ tests: [{ ...start(field), op }], joins: [] })
      cleanCards(gateWith(text), 1)
      assert.equal(write(read(text)), text)
      assert.doesNotMatch(say(text), /undefined|NaN|_/, text)
    }
  for (const text of [
    'my_hp < opp_hp and distance <= 2 or opp_air == true',
    'round in 1,3',
    'opp_last in [jab, kick]',
  ]) {
    cleanCards(gateWith(write(read(text))), 1)
    assert.doesNotMatch(say(text), /undefined|_/)
  }
  for (const [name, text] of PRESETS) {
    cleanCards(gateWith(text), 1)
    assert.equal(nameOf(text), name)
  }
})

test('a question keeps the order of its parts and of the words between them', () => {
  const text = 'distance <= 2 or beat >= 13 and my_hp < opp_hp or opp_last in block,parry'
  const { tests, joins } = read(text)
  assert.deepEqual(joins, ['or', 'and', 'or'])
  assert.deepEqual(tests[2], { field: 'my_hp', op: '<', values: ['opp_hp'] })
  assert.equal(write({ tests, joins }), text)
})

test('the line above the buttons follows the match', () => {
  const side = change => ({ name: 'Brie', cheese: 0, ready: false, ...change })
  const match = change => ({
    status: 'live',
    phase: 'seal',
    round: 1,
    pot: 0,
    rounds: [],
    boards: { a: [], b: [] },
    a: side(),
    b: side(),
    ...change,
  })
  const draft = createDraft({ round: 1 })
  const line = (change, state = {}) => readout.status({ match: match(change), me: 'a', draft, state })[1]
  assert.match(line(), /More health wins the round/)
  draft.lay('A2', 'jab')
  assert.match(line(), /^3 cards left. Tap the cell with the plus/)
  assert.match(line({ status: 'waiting', b: null }), /when a rival is here/)
  assert.match(line({ a: side({ ready: true }) }), /Waiting for \u2068Brie\u2069\./)
  assert.match(line({}, { sure: true }), /still lay 3 cards/)
  assert.equal(line({}, { flash: 'Oh no' }), 'Oh no')
  assert.match(line({}, { held: 'kick', news: 'By the way' }), /tap the cell for Roundhouse/)
  assert.equal(line({}, { news: 'By the way' }), 'By the way')
  draft.undo()
  assert.match(line({}, { news: 'By the way' }), /More health wins the round/, 'the first help comes before any news')
  assert.match(line({}, { trying: true }), /^No answer yet\. Your cards are safe/)
})

test('before the last round a player knows what it has to bring', () => {
  const at = (mine, theirs, pot = 0) => {
    const fighter = (cheese, dealt) => ({ name: 'Brie', cheese, dealt })
    return readout.stakes({ status: 'live', round: 6, pot, a: fighter(mine, 400), b: fighter(theirs, 390) }, 'a')
  }
  // The round pays 3 wedges, and one more for a knockout.
  assert.match(at(9, 4), /already yours\.$/)
  assert.match(at(9, 5), /Only a knockout against you/)
  assert.match(at(8, 5), /unless you lose it.*You have 400, they have 390/)
  assert.match(at(7, 6), /Win it or draw it/)
  assert.match(at(6, 6), /Whoever wins it.*After a draw, more damage/)
  assert.match(at(6, 7), /Win it, and/)
  assert.match(at(5, 8), /A knockout wins.*Any other win levels it/)
  assert.match(at(5, 9), /need a knockout to level it/)
  assert.match(at(4, 9), /out of reach\.$/)
  assert.match(at(4, 9, 3), /Win it, and/, 'the wedges of a draw count too')
})

test('names and taunts of strangers are never markup', () => {
  const evil = '<img src=x>'
  const cards = row('jab', 'kick', 'sweep', 'grab').map(card => ({ ...card, round: 1 }))
  const match = {
    status: 'live',
    phase: 'seal',
    round: 1,
    pot: 0,
    rounds: [],
    boards: { a: cards, b: cards },
    a: { name: evil, cheese: 0 },
    b: { name: evil, cheese: 0 },
  }
  const last = { ...simulated(match, 'a', cards), taunts: { a: evil, b: evil } }
  const after = { ...match, round: 2, rounds: [last] }
  for (const html of [
    readout.score(after, 'a'),
    readout.rivalText({ ...match, boards: { a: [], b: [] } }, 'a'),
    readout.lastRound(after, 'a'),
  ]) {
    assert.match(html, /&#60;img/)
    assert.doesNotMatch(html, /<img/)
  }
})

test('the analysis agrees with fights: a card called unreachable is never played', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const any = list => list[Math.floor(random() * list.length)]
  const ways = ['up', 'down', 'left', 'right']
  const cells = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3', 'D1', 'D2', 'D3']
  const board = () =>
    Array.from({ length: 7 }, (_, i) => {
      const at = i ? any(cells) : 'A2'
      const card =
        i % 3 === 2
          ? { at, if: [{ test: any(PRESETS)[1], go: any(ways) }], else: any(ways) }
          : { at, move: any(RULES.cards), out: any(ways), ...(random() < 0.5 ? { miss: any(ways) } : {}) }
      return { ...card, round: 1 }
    })
  let idle = 0
  for (let n = 0; n < 400; n++) {
    const mine = board()
    const { idle: never, tired } = analyse(mine)
    idle += never.length
    const beats = runRound(mine, board(), 3, { explain: true }).beats
    const last = {}
    for (const { beat, a } of beats) {
      for (const stop of a.path) assert.ok(stop.card === null || !never.includes(stop.card))
      // Cards that are passed through make a way shorter than the pipes say, so only full ways are compared.
      const passed = a.path.some(stop => stop.why)
      if (passed) for (const move in last) delete last[move]
      if (a.card !== null) {
        const early = last[a.move] && beat - last[a.move].beat <= RULES.fresh
        if (
          early &&
          mine[a.card] &&
          (RULES.moves[a.move].dmg || a.move === 'parry') &&
          !beats.slice(last[a.move].beat - 1, beat).some(b => b.a.move === 'stunned')
        )
          assert.ok(tired.has(last[a.move].card), `${a.move} came back unannounced`)
      }
      if (a.card === null) for (const move in last) delete last[move]
      else last[a.move] = { beat, card: a.card }
    }
  }
  assert.ok(idle > 100)
})

test('notes name what is wrong with a board', () => {
  const texts = (cards, round = 1) =>
    notes(
      cards.map(card => ({ round, ...card })),
      round,
    )
      .map(note => note.text)
      .join(' ')
  assert.match(texts([{ at: 'B2', move: 'jab', out: 'right' }]), /enters at A2/)
  assert.match(texts([...row('jab'), { at: 'C3', move: 'kick', out: 'up' }]), /never reaches Roundhouse on C3/)
  const lost = [...row('jab'), { at: 'C3', move: 'kick', out: 'up' }, { at: 'D1', move: 'grab', out: 'up' }]
  assert.match(texts(lost), /never reaches Roundhouse on C3 and Cheese Slam on D1\. Turn a pipe towards them/)
  assert.match(texts(row('block', 'parry')), /Two guards in a row/)
  assert.match(texts(row('jab', 'dash'), 2), /Jab Flurry can come back after 1 beat of rest/)
  assert.equal(notes([], 1).length, 0)
})

test('cards that are on their way do not change any more', () => {
  let open = true
  const draft = createDraft({ round: 1, isOpen: () => open })
  draft.lay('A2', 'jab')
  open = false
  assert.match(draft.lay('B2', 'kick'), /on their way/)
  draft.undo()
  assert.deepEqual(
    draft.cards.map(card => card.move),
    ['jab'],
  )
})

test('a lock is sent again when the site is lost or busy, but not after a refusal', async t => {
  globalThis.addEventListener ??= () => {}
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const answers = [new TypeError('Failed to fetch'), Object.assign(Error('slow down'), { status: 429, wait: 9000 })]
  let sent = 0
  const settle = () => new Promise(resolve => setImmediate(resolve))
  const locked = persist(
    async () => {
      sent++
      if (answers.length) throw answers.shift()
      return 'locked'
    },
    () => {},
  )
  await settle()
  t.mock.timers.tick(4000)
  await settle()
  t.mock.timers.tick(8000)
  await settle()
  assert.equal(sent, 2, 'it waits as long as the site asks for')
  t.mock.timers.tick(1000)
  assert.equal(await locked, 'locked')
  const refused = Object.assign(Error('too late to send this'), { code: 'late' })
  await assert.rejects(
    persist(
      async () => Promise.reject(refused),
      () => {},
    ),
    /too late/,
  )
})

test('the verdict says who wins for either seat', () => {
  const strong = row('jump_kick', 'uppercut', 'kick', 'sweep')
  const a = runRound(strong, [], 1)
  assert.equal(verdict(a, 'a').result, 'win')
  assert.equal(verdict(a, 'b').result, 'lose')
  assert.match(verdict(a, 'a').text, /^You win by knockout on beat \d+\. Your /)
  assert.equal(verdict(runRound(strong, strong, 1), 'a').result, 'draw')
  assert.equal(exits(strong[0]).length, 1)
})

test('the scoreboard says who won which round, and the cheese has a slice for every wedge', () => {
  const beats = [{ a: { dmg: 40 }, b: { dmg: 10 } }]
  const match = {
    status: 'live',
    round: 4,
    pot: 2,
    rounds: [
      { winner: 'a', prize: 1, bonus: 1, ko: true, beats },
      { winner: 'b', prize: 1, bonus: 0, beats },
      { winner: null, prize: 2, bonus: 0, beats },
    ],
    a: { name: 'Ann', cheese: 2 },
    b: { name: '<img src=x>', cheese: 1 },
  }
  const nameOf = seat => match[seat].name
  const line = track(match, nameOf)
  assert.match(line, /round 1: 2 wedges for Ann, round 2: 1 wedge for &#60;img src=x&#62;, round 3: a draw/)
  assert.match(line, new RegExp(`round 4: ${RULES.wedges_by_round[3] + 2} wedges to win`), 'a draw adds its wedges')
  assert.equal(line.match(/class="won"/g).length, 2)
  assert.equal(wheel(match).match(/<g /g).length, 3)
  assert.doesNotMatch(wheel({ a: { cheese: 0 }, b: { cheese: 0 } }), /NaN|<g /)
  assert.doesNotMatch(wheel({ a: { cheese: 1 }, b: { cheese: 0 }, winner: 'a' }), /NaN/)
  const bars = duels(match, nameOf)
  assert.match(bars, /aria-label="Ann won round 1 by knockout, damage 40 to 10"/)
  assert.match(bars, /--l:25\.0%/)
  assert.doesNotMatch(bars, /<img/)
})
