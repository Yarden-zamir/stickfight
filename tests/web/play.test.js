import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanCards, runRound } from '../../src/engine/index.js'
import { createDraft, exits } from '../../src/web/play/draft.js'
import { analyse, notes } from '../../src/web/play/insight.js'
import { COMPARE, FIELDS, PRESETS, nameOf, read, say, start, write } from '../../src/web/play/question.js'
import { verdict } from '../../src/web/play/verdict.js'
import { RULES } from '../../src/web/play/words.js'

const row = (...moves) => moves.map((move, i) => ({ at: 'ABCD'[i] + 2, move, out: 'right' }))
const gateWith = text => [{ at: 'A2', if: [{ test: text, go: 'right' }], else: 'down' }]

test('four taps on cards make a legal, connected board', () => {
  const draft = createDraft({ round: 1 })
  for (const move of ['jump_kick', 'gate', 'sweep', 'uppercut']) assert.equal(draft.lay(draft.suggest(), move), '')
  assert.equal(cleanCards(draft.cards, 1).length, 4)
  assert.equal(analyse(draft.board).idle.length, 0)
  assert.match(draft.lay('D3', 'jab'), /All 4 cards/)
})

test('a round takes one gate, and old cards only change by covering them', () => {
  const laid = row('jab', 'kick').map(card => ({ ...card, round: 1 }))
  const draft = createDraft({ round: 2, laid })
  assert.equal(draft.lay('A2', 'gate'), '')
  assert.match(draft.lay('C2', 'gate'), /One gate a round/)
  assert.match(draft.turn('B2', 'out', 'up'), /earlier rounds/)
  assert.equal(draft.lay('B2', 'grab'), '')
  assert.equal(draft.top('B2').move, 'grab')
  cleanCards(draft.cards, 2)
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
  assert.match(texts(row('block', 'parry')), /Two guards in a row/)
  assert.match(texts(row('jab', 'dash'), 2), /Jab Flurry can come back after 1 beat of rest/)
  assert.equal(notes([], 1).length, 0)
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
