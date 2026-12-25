import { MAX_TESTS, MAX_TEST_LENGTH, MOVES } from './constants.js'
import { BadCard, quote } from './errors.js'

const RESULTS = [
  'blocked',
  'dodged',
  'healed',
  'hit',
  'interrupted',
  'none',
  'parried',
  'parry',
  'slipped',
  'stuffed',
  'whiff',
]

const number = text => ({ type: 'number', text })
const flag = text => ({ type: 'flag', text })
const move = text => ({ type: 'move', text })
const result = text => ({ type: 'result', text })

const FIELD = {
  beat: number('1 to 16, up to 20 in overtime'),
  round: number('1 to 6'),
  distance: number('1 to 12, fighters start 4 apart'),
  lane_gap: number('0 to 2 lanes between you, 0 is the same lane'),
  my_air: flag('true while you fly'),
  opp_air: flag('true while the opponent flies'),
  my_hp: number('0 to 100'),
  opp_hp: number('0 to 100'),
  hp_lead: number('my_hp - opp_hp'),
  my_power: number('0 to 9, starts at round - 1'),
  opp_power: number('same, for the opponent'),
  my_wall: number('free tiles behind me'),
  opp_wall: number('free tiles behind the opponent'),
  my_last: move('what I did last beat: a move, scrap, stunned, or none on beat 1'),
  opp_last: move('same, for the opponent'),
  my_result: result('how my last beat went: ' + RESULTS.join(', ')),
  opp_result: result('same, for the opponent'),
  opp_repeats: number('how many beats in a row the opponent just used the same move, 0 on beat 1'),
  visits: number('gates only: how often the spark came through this gate before, this round'),
  opp_stunned: flag('true when the opponent loses this beat'),
}

/** Everything a condition can look at, with an explanation. */
export const FIELDS = Object.freeze(
  Object.fromEntries(Object.entries(FIELD).map(([name, field]) => [name, field.text])),
)

const COMPARE = {
  '==': (a, b) => a === b,
  '!=': (a, b) => a !== b,
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
}
export const OPERATORS = [...Object.keys(COMPARE), 'in']

const TEST = /^\s*([\p{L}\p{N}_]+)\s*(==|!=|<=|>=|<|>|\bin(?![\p{L}\p{N}_]))\s*(.+?)\s*$/u

const isNumberField = name => Object.hasOwn(FIELD, name) && FIELD[name].type === 'number'
const unquote = text => text.replace(/^['"]+|['"]+$/g, '')
const unlist = text => text.replace(/^[[\]()]+|[[\]()]+$/g, '')

function badCondition(text) {
  return new BadCard(`bad condition ${quote(text, 80)}: write "field op value", e.g. "distance <= 2"`)
}

/** How the words after an operator become values that the field can have. */
const READ = {
  number(field, words, written) {
    if (!words.every(word => /^-?\d{1,4}$/.test(word)))
      throw new BadCard(`${field} compares with whole numbers or another number field, got ${quote(written, 40)}`)
    return words.map(Number)
  },
  flag(field, words) {
    const values = words.map(word => word.toLowerCase())
    if (!values.every(value => value === 'true' || value === 'false'))
      throw new BadCard(`${field} compares with true or false`)
    return values.map(value => value === 'true')
  },
  result(field, words) {
    const unknown = words.find(word => !RESULTS.includes(word))
    if (unknown !== undefined)
      throw new BadCard(`${field}: unknown result ${quote(unknown, 40)}; use one of ${RESULTS.join(', ')}`)
    return words
  },
  move(field, words) {
    const unknown = words.find(word => !Object.hasOwn(MOVES, word) && word !== 'none' && word !== 'stunned')
    if (unknown !== undefined) throw new BadCard(`${field}: unknown move ${quote(unknown, 40)}`)
    return words
  },
}

/** One test: `{ field, op, values }`, or `{ field, op, other }` when it compares two fields. */
function parseTest(text) {
  const match = TEST.exec(text)
  if (!match) throw badCondition(text)
  const [, field, op, written] = match
  if (!Object.hasOwn(FIELD, field))
    throw new BadCard(`unknown field ${quote(field)}; use one of ${Object.keys(FIELD).join(', ')}`)
  const { type } = FIELD[field]
  if (type === 'number' && op !== 'in' && isNumberField(written)) return { field, op, other: written }
  if (type !== 'number' && !['==', '!=', 'in'].includes(op)) throw new BadCard(`${field} supports only ==, != and in`)
  const words =
    op === 'in'
      ? unlist(written)
          .split(',')
          .map(word => unquote(word.trim()))
      : [unquote(written)]
  return { field, op, values: READ[type](field, words, written) }
}

function parse(text) {
  const either = text.split(/\s+or\s+/).map(part => part.split(/\s+and\s+/).map(parseTest))
  const tests = either.flat()
  if (tests.length > MAX_TESTS) throw new BadCard(`at most ${MAX_TESTS} tests in one condition`)
  const fields = [...new Set(tests.flatMap(test => (test.other ? [test.field, test.other] : [test.field])))]
  return { either, fields }
}

// A search fights the same boards over and over, so conditions are read once.
const parsed = new Map()
const REMEMBER = 4096

/**
 * Reads tests joined by "and" and "or", where "and" binds tighter.
 * Returns `{ either, fields }`: it holds if all tests of one part of `either` hold. `fields` are all it looks at.
 */
export function parseCondition(text) {
  if (typeof text !== 'string' || text.length > MAX_TEST_LENGTH) throw badCondition(text)
  let condition = parsed.get(text)
  if (!condition) {
    condition = parse(text)
    if (parsed.size >= REMEMBER) parsed.clear()
    parsed.set(text, condition)
  }
  return condition
}

function passes({ field, op, values, other }, view) {
  if (op === 'in') return values.includes(view[field])
  return COMPARE[op](view[field], other ? view[other] : values[0])
}

/** Whether a condition from `parseCondition` is true for these values of the fields. */
export const holds = (condition, view) => condition.either.some(tests => tests.every(test => passes(test, view)))
