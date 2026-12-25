import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { MOVES, rules, simulate } from '../../src/engine/index.js'
import { fill, llmsText, promptText } from '../../src/agent/docs.js'
import { print } from '../../src/agent/print.js'
import { trial } from '../../src/agent/simulate.js'
import { slug } from '../../src/agent/store.js'

const text = path => readFile(new URL(`../../${path}`, import.meta.url), 'utf8')
const SITE = 'https://stickfight.yarden-zamir.com'
const jab = { at: 'A2', move: 'jab', out: 'right' }
const kick = { at: 'A2', move: 'jump_kick', out: 'right' }

test('llms.txt has the numbers of the engine and no gaps', async () => {
  const page = llmsText(await text('src/agent/llms.txt'), SITE, rules())
  assert.doesNotMatch(page, /\{\{\w+\}\}|undefined/)
  for (const move of rules().cards) assert.ok(page.includes(`- \`${move}\``), move)
  assert.ok(page.includes(`\`fondue\` (${MOVES.fondue.dmg} dmg`))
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
  const alone = trial({}, match)
  assert.deepEqual(alone, { round: 2, ...simulate(match.your_board, match.opponent_board, 2) })
  const covered = trial({ cards: [kick] }, match)
  assert.equal(covered.beats[0].you.move, 'jump_kick')
})

test('simulate fights every idea against every answer', () => {
  const { fights, won, of } = trial({ cards: [[jab], [kick], []], opponent_cards: [[], [kick]] })
  assert.deepEqual([fights.length, fights[0].length, won.length, of], [3, 2, 3, 2])
  const single = trial({ my_board: [kick], opponent_board: [] })
  assert.deepEqual(
    fights[1][0],
    (({ result, ko, your_hp, opponent_hp }) => ({ result, ko, your_hp, opponent_hp }))(single),
  )
  assert.throws(() => trial({ cards: [[jab], [{ ...jab, at: 'Z1' }]] }), /cards 1, card 0: bad cell/)
  assert.throws(() => trial({ card: [] }), /unknown keys card/)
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
