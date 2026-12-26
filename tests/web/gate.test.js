import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CARDS, cleanCards, exits, improvise, isGate } from '../../src/engine/index.js'
import { gateNote, gateUse, puppetOf, stillText, withoutQuestion } from '../../src/web/play/bench.js'
import { createDraft } from '../../src/web/play/draft.js'
import { planGate } from '../../src/web/play/gate-plan.js'
import { spar } from '../../src/web/play/sparring.js'
import { beside } from '../../src/web/play/words.js'

const ASK = { test: 'distance <= 2', yes: 'uppercut', no: 'jump_kick' }

/** Lays a plan and checks that the gate really leads to both moves. */
function lay(draft, plan, { yes, no }) {
  assert.equal(draft.layPlan(plan.cards), '')
  cleanCards(draft.cards, draft.round)
  const gate = draft.top(plan.at)
  assert.ok(isGate(gate))
  assert.equal(draft.top(beside(plan.at, gate.if[0].go)).move, yes)
  assert.equal(draft.top(beside(plan.at, gate.else)).move, no)
}

test('on an empty board a sentence lays the gate on START with both moves beside it', () => {
  const draft = createDraft({ round: 1 })
  const plan = planGate(draft, ASK)
  assert.deepEqual([plan.at, plan.news], ['A2', 2])
  lay(draft, plan, ASK)
  assert.equal(draft.left, 2)
  draft.undo()
  assert.deepEqual(draft.cards, [], 'one undo takes back the whole sentence')
})

test('a move that lies beside the gate is used again and costs nothing', () => {
  const laid = [
    { at: 'A2', move: 'jab', out: 'right', round: 1 },
    { at: 'B1', move: 'uppercut', out: 'right', round: 1 },
    { at: 'B3', move: 'jump_kick', out: 'right', round: 1 },
  ]
  const draft = createDraft({ round: 2, laid })
  const plan = planGate(draft, ASK)
  assert.deepEqual([plan.at, plan.news, plan.yes.lies, plan.no.lies], ['B2', 0, true, true])
  lay(draft, plan, ASK)
  assert.equal(draft.left, 3)
})

test('a plan says which cards it takes away and which it covers, and spares the ones just laid', () => {
  const laid = [{ at: 'A2', move: 'jab', out: 'right', round: 1 }]
  const draft = createDraft({ round: 2, laid })
  for (const [at, move] of [
    ['B2', 'kick'],
    ['C2', 'sweep'],
    ['C1', 'grab'],
  ])
    draft.lay(at, move)
  const plan = planGate(draft, { ...ASK, at: 'C2' })
  assert.deepEqual([plan.replaces.length, plan.covers], [2, []], JSON.stringify(plan))
  const over = planGate(createDraft({ round: 2, laid }), { ...ASK, at: 'A2' })
  assert.deepEqual([over.replaces, over.covers], [[], ['A2']])
})

test('on any board every plan is legal and does what the sentence says, or says why not', () => {
  let seed = 7
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  let refused = 0
  for (let n = 0; n < 400; n++) {
    const rounds = 1 + (n % 6)
    let laid = []
    for (let round = 1; round < rounds; round++) laid = [...laid, ...cleanCards(improvise(laid, round, random), round)]
    const draft = createDraft({ round: rounds, laid })
    for (let i = n % 4; i > 0; i--) draft.lay(draft.suggest() ?? 'C2', CARDS[(n + i) % CARDS.length])
    const [yes, no] = [CARDS[n % CARDS.length], CARDS[(n * 7 + 1) % CARDS.length]]
    const before = draft.left
    const plan = planGate(draft, { test: 'opp_air == true', yes, no })
    if (plan.problem) {
      refused++
      assert.match(plan.problem, /This needs [12] new/)
      continue
    }
    assert.ok(plan.news <= before + 1)
    lay(draft, plan, { yes, no })
    assert.ok(draft.left >= 0)
  }
  assert.ok(refused < 150, `${refused} of 400 refused`)
})

const board = cleanCards(
  [
    { at: 'A2', if: [{ test: 'distance <= 2', go: 'up' }], else: 'down' },
    { at: 'A1', move: 'uppercut', out: 'left' },
    { at: 'A3', move: 'dash', out: 'left' },
  ],
  1,
)
const side = { name: 'Brie', cheese: 0 }
const match = { match: 'one', round: 1, pot: 0, boards: { a: [], b: [] }, a: side, b: side }

test('after a try a gate knows how often it said yes and no, and what its question is worth', () => {
  const { rounds } = spar(match, 'a', board, [[]], puppetOf('still', 'a', {}))
  const ways = gateUse(rounds[0], 'a').get(0)
  assert.ok(ways[0] > 0 && ways.else > 0)
  assert.match(
    gateNote(board[0], ways, { with: 4, without: 2, of: 5 }).text,
    /yes \d+× and no \d+×.*4 of 5 with it, 2 without/,
  )
  assert.match(gateNote(board[0], { 0: 6 }, null).text, /always said yes/)
  assert.match(gateNote(board[0], undefined, null).text, /never came/)
  const fixed = withoutQuestion(board, board[0])
  assert.deepEqual(
    fixed.map(cards => [...new Set(exits(cards[0]).map(([, go]) => go))]),
    [['up'], ['down']],
  )
})

test('the test fight tells what happened and never calls it a win', () => {
  const told = moves => stillText(spar(match, 'a', board, [[]], puppetOf('still', 'a', moves)).rounds[0], 'a', moves)
  assert.match(told({}), /^Against somebody who stands still: (they fall on beat \d+|\d+ damage)/)
  assert.match(told({ 1: 'block' }), /^With your 1 choice for them: /)
  assert.doesNotMatch(told({}), /win/)
  assert.equal(puppetOf('normal', 'a', {}), null)
})
