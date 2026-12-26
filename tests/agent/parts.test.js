import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { MOVES, improvise, rules, simulate } from '../../src/engine/index.js'
import { fill, llmsText, promptText } from '../../src/agent/docs.js'
import { beatLine } from '../../src/agent/beats.js'
import { readHand } from '../../src/agent/hand.js'
import { lessons } from '../../src/agent/lessons.js'
import { print } from '../../src/agent/print.js'
import { trial } from '../../src/agent/simulate.js'
import { stakes } from '../../src/agent/stakes.js'
import { view } from '../../src/agent/view.js'
import { slug } from '../../src/agent/store.js'

const text = path => readFile(new URL(`../../${path}`, import.meta.url), 'utf8')
const SITE = 'https://stickfight.yarden-zamir.com'
const jab = { at: 'A2', move: 'jab', out: 'right' }
const kick = { at: 'A2', move: 'jump_kick', out: 'right' }

test('llms.txt has the numbers of the engine and no gaps', async () => {
  const page = llmsText(await text('src/agent/llms.txt'), SITE, rules())
  assert.doesNotMatch(page, /\{\{\w+\}\}|undefined/)
  for (const move of Object.keys(MOVES)) assert.ok(page.includes(`- \`${move}\``), move)
  assert.ok(page.includes(`\`fondue\` (${MOVES.fondue.dmg} dmg`))
  assert.ok(page.includes('hits mid and high') && page.includes('guards low, mid, high') && page.includes('push 3'))
  for (const field of Object.keys(rules().fields)) assert.ok(page.includes(`- \`${field}\`:`), field)
})

test('the prompt is short, and the README shows the same one', async () => {
  const template = await text('src/agent/prompt.txt')
  assert.ok(template.length < 600)
  assert.ok((await text('README.md')).includes(promptText(template, SITE).trim()))
  assert.throws(() => fill('{{NOTHING}}', {}))
})

test('simulate lays cards on the boards of the match', () => {
  const match = { round: 2, your_board: [{ ...jab, round: 1 }], opponent_board: [{ ...jab, round: 1 }] }
  const { beats, ko, ...result } = simulate(match.your_board, match.opponent_board, 2)
  assert.deepEqual(trial({ beats: true }, match), { round: 2, ...result, margin: 0, knocked_out: 'both', beats })
  const covered = trial({ cards: [kick] }, match)
  assert.match(covered.beats[0], /^1 \| you jump_kick A2 hit \d+ late \| opponent jab A2/)
  assert.equal(covered.margin, covered.your_hp - covered.opponent_hp)
})

test('simulate names every idea and every reply, the safest idea first', () => {
  const input = { cards: { nothing: [], 'jab wall': [jab], leap: [kick] }, opponent_cards: { same: [], jab: [jab] } }
  const { best, ideas } = trial(input)
  assert.equal(ideas.at(-1).idea, 'nothing')
  assert.equal(ideas[0].idea, best)
  assert.deepEqual(Object.keys(ideas[0]), ['idea', 'wins', 'vs same', 'vs jab'])
  const wall = ideas.find(({ idea }) => idea === 'jab wall')
  const one = trial({ cards: [jab] })
  assert.equal(wall['vs same'], `${one.result} +${one.margin}${one.knocked_out ? ' KO' : ''}`)
  assert.equal(wall['vs jab'], 'draw 0')
  const names = input => trial(input).ideas.map(({ idea }) => idea)
  assert.deepEqual(names({ cards: [[], [jab]], opponent_cards: [] }), ['idea 2', 'idea 1'])
  assert.deepEqual(names({ cards: [jab], opponent_cards: { a: [], b: [kick] } }), ['your cards'])
  assert.deepEqual(names({ cards: { 1: [], 2: [jab] } }), ['2', '1'], 'also when the names are numbers')
})

test('simulate fights by the rules that the match began with', () => {
  const input = { cards: [{ at: 'A2', move: 'fondue', out: 'right' }], beats: true }
  const first = rules => trial(input, { round: 1, rules, your_board: [], opponent_board: [] }).beats[0].you
  assert.deepEqual(
    [first(4), first(6), first(undefined)].map(({ calc }) => calc.base),
    [40, 24, 24],
  )
})

test('simulate says which idea is wrong', () => {
  assert.throws(() => trial({ cards: { good: [jab], bad: [{ ...jab, at: 'Z1' }] } }), /^BadCard: bad: card 1: bad cell/)
  assert.throws(() => trial({ cards: jab }), /^BadCard: at: cards must be a list/)
  assert.throws(() => trial({ cards: {} }), /at least one idea/)
  assert.throws(() => trial({ card: [] }), /unknown keys card/)
  assert.throws(() => trial({ my_board: {} }), /my_board must be a list/)
})

test('the example of llms.txt and the loop with the scrap do what the text says', async () => {
  const page = await text('src/agent/llms.txt')
  const [, hand] = /<<'CARDS'\n([\s\S]*?)CARDS/.exec(page)
  assert.equal(trial({ cards: JSON.parse(hand) }).result, 'won')
  const loop = [
    { at: 'A2', if: [{ test: 'my_last == uppercut', go: 'left' }], else: 'right' },
    { at: 'B2', move: 'jump_kick', out: 'right' },
    { at: 'C2', move: 'grab', out: 'right' },
    { at: 'D2', move: 'kick', out: 'up' },
    { at: 'D1', move: 'uppercut', out: 'up' },
  ]
  const { beats } = trial({ cards: loop, opponent_cards: [{ ...jab, move: 'charge' }], beats: true })
  assert.deepEqual(
    beats.slice(0, 6).map(({ you }) => you.move),
    ['jump_kick', 'grab', 'kick', 'uppercut', 'scrap', 'jump_kick'],
  )
  assert.ok(beats.every(({ you }) => !you.calc?.by.wear))
})

test('all wrong cards are named at once, and cards may be copied from a board', () => {
  assert.deepEqual(readHand([{ ...jab, round: 1 }], 2), [{ ...jab, round: 2 }])
  const bad = [{ ...jab, at: 'Z1' }, jab, { at: 'B1', move: 'jab' }]
  assert.throws(() => readHand(bad, 1), /^BadCard: card 1: bad cell 'Z1'.*; card 3 \(B1\): out must be/)
  assert.throws(() => readHand([jab, jab], 1), /^BadCard: card 2 \(A2\): A2 is used twice/)
  assert.throws(() => readHand('jab', 1), /^BadCard: cards must be a list/)
})

test('lessons say what every gate did, which hits were weak and what the meltdown cost', () => {
  const gate = { at: 'A2', if: [{ test: 'visits == 0', go: 'left' }], else: 'right' }
  const { beats } = simulate([gate, { at: 'B2', move: 'grab', out: 'left' }], [{ ...jab, move: 'charge' }], 1)
  const notes = lessons(beats)
  const plays = beats.filter(({ you }) => you.move === 'grab').length
  assert.match(notes[0], new RegExp(`^Gate A2: else to B2 grab ${plays}x \\(dealt \\d+, took 0\\); test 1 to START 1x`))
  assert.match(notes[1], /^Your weak hits: \d+ worn \(B2 grab\)\.$/)
  assert.deepEqual(lessons([]), [])
  const calm = simulate([], [], 1).beats
  assert.match(
    lessons(calm).at(-1),
    /^Before the meltdown you dealt (\d+), took \1\. From beat 13 on you dealt (\d+), took \2\.$/,
  )
})

test('stakes say what a round pays and what it takes to win', () => {
  const at = (round, mine, theirs, pot = 0) =>
    stakes({ round, pot, a: { cheese: theirs, dealt: 80 }, b: { cheese: mine, dealt: 95 } }, 'b')
  assert.equal(
    at(4, 3, 2, 2),
    'This round pays 4 wedges (2 from draws), and 1 more for a knockout. 10 wedges are left in the match. ' +
      'Without knockouts you need 5 of them to win it, the opponent 6. ' +
      'Equal wedges: total damage decides (you 95, opponent 80 so far).',
  )
  assert.match(
    at(6, 6, 3),
    /You win the match with any win or a draw\. The wedges are equal with a loss\. You lose it with a loss by knockout\./,
  )
  assert.match(at(6, 5, 2), /win the match with any win or a draw\. The wedges are equal with a loss\./)
  assert.match(at(6, 6, 2), /You win the match with any win, a draw or a loss\./)
  assert.match(at(5, 9, 1), /Without knockouts you need none of them to win it, the opponent cannot win it\./)
  assert.match(at(5, 10, 1), /The match is decided: nobody can take it from you any more/)
  assert.match(at(5, 1, 10), /The match is decided: you cannot win it any more/)
  assert.match(at(6, 9, 1), /You win the match whatever happens\. Equal wedges: total/)
  assert.match(at(6, 1, 9), /^This round pays 3 wedges, .* last one\. You lose it whatever happens\./)
})

test('a waiting player sees nothing that could be taken for the new round', () => {
  const fighter = name => ({ name, cheese: 0, dealt: 0, ready: false })
  const beat = { beat: 1 }
  for (const s of ['a', 'b'])
    beat[s] = { move: 'scrap', card: null, path: [], result: 'hit', dmg: 7, hp: 0, x: s === 'a' ? 5 : 6, z: 0 }
  const round = {
    round: 1,
    beats: [beat],
    winner: 'a',
    ko: true,
    hp: [0, 0],
    beyond: [1, 9],
    dealt: [7, 7],
    prize: 1,
    bonus: 1,
  }
  const more = { taunts: { a: 'Ha', b: '' }, decks: { a: [], b: [] }, cheese: { a: 2, b: 0 } }
  const live = {
    match: 'f'.repeat(16),
    status: 'live',
    phase: 'seal',
    round: 2,
    pot: 0,
    deadline: 60_000,
    boards: { a: [], b: [] },
  }
  const match = { ...live, a: fighter('A'), b: fighter('B'), rounds: [{ ...round, ...more }] }
  const look = (match, seat) => view(match, seat, { site: 'https://x', now: 0 })
  const mine = look(match, 'a')
  assert.deepEqual([mine.your_seconds_left, mine.opponent_taunt, mine.last_round.length], [60, '(said nothing)', 1])
  assert.deepEqual(
    [mine.round_result.knocked_out, mine.history[0].knocked_out, mine.history[0].result],
    ['both', 'both', 'won'],
  )
  assert.equal(look(match, 'b').opponent_taunt, 'Ha')
  const missed = { ...match, a: { ...match.a, missed: 1 } }
  assert.match(look(missed, 'a').round_result.notes[0], /^Your time ran out/)
  assert.match(look(missed, 'b').round_result.notes[0], /^Your opponent missed the turn/)
  const waiting = look({ ...match, a: { ...match.a, ready: true } }, 'a')
  assert.equal(waiting.opponent_seconds_left, 60)
  for (const key of ['round_result', 'last_round', 'opponent_taunt', 'your_seconds_left'])
    assert.ok(!(key in waiting), key)
  assert.equal(waiting.history.length, 1)
  assert.ok(!('round_result' in look({ ...match, rounds: [] }, 'a')), 'nothing was fought yet')
})

test('a beat fits in a line', () => {
  const you = { move: 'uppercut', at_cell: 'C2', result: 'hit', dmg: 36, hp: 64, x: 5, z: 0, air: false }
  const opponent = { move: 'scrap', at_cell: null, result: 'whiff', dmg: 0, boo: 8, hp: 12, x: 7, z: 1, air: true }
  assert.equal(
    beatLine({ beat: 13, heat: 1.5, you, opponent }),
    '13 x1.5 | you uppercut C2 hit 36 | opponent scrap START whiff, crowd 8 | hp 64:12 | distance 2, lane_gap 1 | in the air: opponent',
  )
})

test('a beat says which gates sent the spark there, and why a hit was weak', () => {
  const path = [{ at: 'B2', exit: 'out' }, { at: 'A2', exit: 0, saw: { visits: 0 } }, { at: 'A1' }]
  const calc = { base: 9, by: { wear: 0.5, late: 0.5 } }
  const you = { move: 'jab', at_cell: 'A1', result: 'hit', dmg: 2, calc, path, hp: 90, x: 5, z: 0 }
  const opponent = { move: 'stunned', at_cell: null, result: null, dmg: 0, path: [], hp: 80, x: 6, z: 0 }
  assert.match(
    beatLine({ beat: 4, you, opponent }),
    /^4 \| you A2 test 1 > jab A1 hit 2 worn late \| opponent stunned \|/,
  )
})

test('what is printed is the same JSON, with a line per item', () => {
  const value = {
    a: 1,
    none: undefined,
    long: Array.from({ length: 30 }, (_, i) => ({ i, text: 'cheese' })),
    deep: { list: [1], s: 'x'.repeat(120) },
  }
  assert.deepEqual(JSON.parse(print(value)), JSON.parse(JSON.stringify(value)))
  assert.ok(
    print(value)
      .split('\n')
      .some(line => line.trim() === '{"i":3,"text":"cheese"},'),
  )
})

test('a fighter name makes a folder name', () => {
  assert.equal(slug('Gouda Vibes'), 'gouda-vibes')
  assert.equal(slug('../../etc'), 'etc')
  assert.equal(slug('...'), 'fighter')
})

test('after a double knockout the margin says how much further the other one fell', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const boards = Array.from({ length: 24 }, () => improvise([], 1, random))
  const named = Object.fromEntries(boards.map((board, i) => [`b${i}`, board]))
  const { ideas } = trial({ cards: named, opponent_cards: named, my_board: [], opponent_board: [], round: 1 })
  const doubles = ideas.flatMap(row => Object.values(row)).filter(fight => fight.endsWith('double KO'))
  assert.ok(doubles.some(fight => fight.startsWith('won')))
  for (const fight of doubles) assert.match(fight, /^(won \+[1-9]|lost -[1-9]|draw 0)/)
})
