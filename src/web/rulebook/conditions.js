// Conditions for people: with icons, and as a sentence. What they mean is the engine's business.
import { holds, parseCondition } from '../../engine/index.js'
import { icon } from './icons.js'
import { esc, title } from './names.js'

/** Every field: its icon, whose it is, and how a sentence calls it. */
export const FIELD = {
  my_hp: ['hp', 'me', 'health'],
  opp_hp: ['hp', 'foe', 'health'],
  my_power: ['power', 'me', 'power'],
  opp_power: ['power', 'foe', 'power'],
  my_wall: ['wall', 'me', 'room behind'],
  opp_wall: ['wall', 'foe', 'room behind'],
  my_air: ['air', 'me', 'flying'],
  opp_air: ['air', 'foe', 'flying'],
  opp_stunned: ['stunned', 'foe', 'down'],
  my_last: ['last', 'me', 'last move'],
  opp_last: ['last', 'foe', 'last move'],
  my_result: ['result', 'me', 'last result'],
  opp_result: ['result', 'foe', 'last result'],
  opp_repeats: ['repeats', 'foe', 'repeats'],
  distance: ['distance', '', 'the distance'],
  lane_gap: ['lane', '', 'the lane gap'],
  beat: ['beat', '', 'the beat'],
  round: ['round', '', 'the round'],
  hp_lead: ['hp', 'me', 'health lead'],
  visits: ['visits', '', 'visits'],
}
const SIGN = { '==': '=', '!=': '≠', '<=': '≤', '>=': '≥', '<': '<', '>': '>', in: '=' }
const WORDS = {
  '==': 'is',
  '!=': 'is not',
  '<': 'is below',
  '>': 'is above',
  '<=': 'is at most',
  '>=': 'is at least',
  in: 'is',
}
const FLAGS = ['my_air', 'opp_air', 'opp_stunned']
const isMoveField = field => field.endsWith('_last')

/** A value as the screen shows it. */
const shown = (field, value) =>
  field.endsWith('_power') ? `${value + 1}k` : field === 'opp_repeats' ? value + '×' : value

/** Whether a flag has to be set for the test to hold. */
const wantsFlag = ({ op, values }) => (op === '!=') !== values[0]

/**
 * chip(move) draws a move. parse and fields are for matches whose conditions the engine no longer reads.
 */
export function createConditions({ chip, parse = parseCondition, fields = FIELD }) {
  /** true, false, or undefined when the gate did not look at it. */
  function held(test, saw) {
    const looked = [test.field, test.other].every(field => !field || saw?.[field] !== undefined)
    return looked ? holds({ either: [[test]] }, saw) : undefined
  }

  function operand(field, now) {
    const [symbol, who] = fields[field]
    const drawn =
      field === 'hp_lead' ? `${icon('hp')}<em>−</em><span class="opd foe">${icon('hp')}</span>` : icon(symbol)
    let value = ''
    if (now !== undefined && !FLAGS.includes(field))
      value = `<small>${esc(isMoveField(field) ? title(String(now)) : shown(field, now))}</small>`
    return `<span class="opd ${who}" data-t="f:${field}">${drawn}${value}</span>`
  }

  function drawTest(test, saw) {
    const { field, op, values, other } = test
    const ok = held(test, saw)
    const html = body => `<span class="ts ${ok === undefined ? '' : ok ? 'ok' : 'no'}">${body}</span>`
    if (FLAGS.includes(field)) return html((wantsFlag(test) ? '' : '<b class="not">not</b>') + operand(field))
    const value = v => (isMoveField(field) ? chip(v) : `<b>${esc(shown(field, v))}</b>`)
    const right = other ? operand(other, saw?.[other]) : values.map(value).join('<em>/</em>')
    return html(`${operand(field, saw?.[field])}<b class="sg">${SIGN[op]}</b>${right}`)
  }

  /** A condition as icons. With saw, the values the gate saw stand next to their icons, and every test says whether it held. */
  function draw(text, saw) {
    const all = tests =>
      tests.map((test, i) =>
        i ? `<span class="with"><b class="and">+</b>${drawTest(test, saw)}</span>` : drawTest(test, saw),
      )
    const either = parse(text).either.map(tests => `<span class="all">${all(tests).join('')}</span>`)
    const label = esc(sentence(text, ['me', 'the rival']))
    return `<span class="cond" data-t="test" data-x="${esc(text)}" aria-label="${label}">${either.join('<b class="or">or</b>')}</span>`
  }

  function call(field, [me, foe]) {
    const [, who, name] = fields[field]
    if (!who) return name
    const owner = who === 'me' ? me : foe
    return `${owner === 'me' ? 'my' : owner + "'s"} ${name}`
  }

  function say(test, names) {
    const { field, op, values, other } = test
    const [me, foe] = names
    if (FLAGS.includes(field)) {
      const mine = field === 'my_air'
      const who = !mine ? `${foe} is` : me === 'me' ? 'I am' : `${me} is`
      return `${who} ${wantsFlag(test) ? '' : 'not '}${fields[field][2]}`
    }
    const zero = op === '==' && values?.[0] === 0
    if (field === 'visits')
      return zero
        ? 'the spark has not used this gate yet this round'
        : `earlier visits to this gate: ${SIGN[op]} ${other ?? values}`
    if (field === 'opp_repeats') return `beats in a row that ${foe} used the same move: ${SIGN[op]} ${other ?? values}`
    if (field === 'lane_gap' && zero) return 'both stand in the same lane'
    const word = v => (isMoveField(field) ? (v === 'none' ? 'nothing yet' : title(v)) : shown(field, v))
    const list = other ? [call(other, names)] : values.map(word)
    return `${call(field, names)} ${WORDS[op]} ${list.join(' or ')}`
  }

  /** A condition as a sentence. names: how to call this fighter and the rival. */
  const sentence = (text, names) =>
    parse(text)
      .either.map(tests => tests.map(test => say(test, names)).join(' and '))
      .join(', or ')

  return { draw, sentence }
}
