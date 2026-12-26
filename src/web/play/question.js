// The question of a gate, as a list of tests a person can edit. The text form is the one the rules check.
import { parseCondition } from '../../engine/index.js'
import { RULES, count, listing, title } from './words.js'

export const MAX_TESTS = RULES.board.max_tests

const number = (group, name, say, min, max, start, unit = '') => ({
  type: 'number',
  group,
  name,
  say,
  min,
  max,
  start,
  unit,
})
const flag = (group, name, yes, no) => ({ type: 'flag', group, name, yes, no })

/** Everything a gate can look at. The keys are the fields of the rules. */
export const FIELDS = {
  distance: number('The ring', 'Distance between us', 'the distance', 1, 12, 2, 'tile'),
  lane_gap: number('The ring', 'Lanes between us', 'the lanes between us', 0, 2, 0, 'lane'),
  my_wall: number('The ring', 'Free tiles behind me', 'the room behind me', 0, 11, 2, 'tile'),
  opp_wall: number('The ring', 'Free tiles behind the rival', 'the room behind the rival', 0, 11, 2, 'tile'),
  opp_last: { type: 'move', group: 'The rival', name: "Rival's last move", say: "the rival's last move" },
  opp_result: {
    type: 'result',
    group: 'The rival',
    name: "How the rival's last beat went",
    say: "the rival's last beat",
  },
  opp_repeats: number(
    'The rival',
    'Beats in a row with the same move',
    'the rival used the same move for',
    0,
    20,
    2,
    'beat',
  ),
  opp_stunned: flag('The rival', 'Rival is knocked down', 'the rival is down', 'the rival is not down'),
  opp_air: flag('The rival', 'Rival is flying', 'the rival is flying', 'the rival is on the ground'),
  opp_hp: number('The rival', "Rival's health", "the rival's health", 0, 100, 40),
  opp_power: number('The rival', "Rival's power", "the rival's power", 0, 9, 5),
  my_last: { type: 'move', group: 'Me', name: 'My last move', say: 'my last move' },
  my_result: { type: 'result', group: 'Me', name: 'How my last beat went', say: 'my last beat' },
  my_air: flag('Me', 'I am flying', 'I am flying', 'I am on the ground'),
  my_hp: number('Me', 'My health', 'my health', 0, 100, 40),
  my_power: number('Me', 'My power', 'my power', 0, 9, 5),
  hp_lead: number('Me', 'My health minus theirs', 'my health lead', -100, 100, 0),
  beat: number('Time', 'Beat of this round', 'the beat', 1, 20, 13),
  round: number('Time', 'Round of this fight', 'the round', 1, 6, 4),
  visits: number('Time', 'Earlier visits to this gate', 'the earlier visits to this gate', 0, 20, 0),
}

export const RESULTS = {
  hit: 'landed a hit',
  blocked: 'was blocked',
  parried: 'ran into a counter',
  dodged: 'was dodged',
  whiff: 'hit thin air',
  stuffed: 'was beaten to it',
  parry: 'countered a hit',
  slipped: 'slipped a hit',
  healed: 'healed',
  interrupted: 'was hit while eating',
  none: 'nothing to tell',
}

export const COMPARE = {
  '<=': 'at most',
  '>=': 'at least',
  '==': 'exactly',
  '!=': 'not',
  '<': 'less than',
  '>': 'more than',
  in: 'one of',
}
export const isNumber = field => FIELDS[field]?.type === 'number'

/**
 * Good first questions, so that nobody has to start with a field and an operator: name, test, how it goes on
 * after "if", and the one word that fits on a gate on a phone. */
export const PRESETS = [
  ['The rival is close', 'distance <= 2', 'the rival is close', 'close'],
  ['The rival is far away', 'distance > 3', 'the rival is far away', 'far'],
  ['The rival just guarded', 'opp_last in block,parry,dodge', 'the rival just guarded', 'guard'],
  ['The rival is down', 'opp_stunned == true', 'the rival is down', 'down'],
  ['The rival is flying', 'opp_air == true', 'the rival is flying', 'flies'],
  ['The rival repeats a move', 'opp_repeats >= 2', 'the rival repeats a move', 'again'],
  ['My last hit landed', 'my_result == hit', 'my last hit landed', 'I hit'],
  ['I have less health', 'my_hp < opp_hp', 'I have less health', 'I lose'],
  ['The last beats, with extra damage', `beat >= ${RULES.meltdown.first_beat}`, 'the last beats are on', 'late'],
  ['First time through this gate', 'visits == 0', 'the spark is here for the first time', 'first'],
]

/**
 * `{ tests: [{ field, op, values }], joins: ['and' | 'or', ...] }`, with one join between two tests. Values are text,
 * and the only one is the name of a field when two fields are compared.
 */
export function read(text) {
  const { either } = parseCondition(text)
  return {
    tests: either
      .flat()
      .map(({ field, op, values, other }) => ({ field, op, values: other ? [other] : values.map(String) })),
    joins: either.flatMap((tests, i) => tests.map((_, n) => (n ? 'and' : 'or')).slice(i ? 0 : 1)),
  }
}

const writeTest = ({ field, op, values }) => `${field} ${op} ${op === 'in' ? values.join(',') : values[0]}`
export const write = ({ tests, joins }) =>
  tests.map((test, i) => (i ? `${joins[i - 1]} ` : '') + writeTest(test)).join(' ')

/** A sensible first test for a field. */
export function start(field) {
  const meta = FIELDS[field]
  if (meta.type === 'number')
    return {
      field,
      op:
        field === 'beat' || /repeats|power/.test(field)
          ? '>='
          : field === 'visits' || field === 'lane_gap'
            ? '=='
            : '<=',
      values: [String(meta.start)],
    }
  if (meta.type === 'flag') return { field, op: '==', values: ['true'] }
  return { field, op: 'in', values: [meta.type === 'move' ? 'block' : 'hit'] }
}

/** Power as the arena shows it: the first level is 1k. */
export const shown = (field, value) => (/_power$/.test(field) ? `${Number(value) + 1}k` : value)
const moveWord = move => (move === 'none' ? 'nothing yet' : move === 'stunned' ? 'lying down' : title(move))
export const valueWord = (field, value) =>
  FIELDS[field].type === 'move'
    ? moveWord(value)
    : FIELDS[field].type === 'result'
      ? RESULTS[value] || value
      : shown(field, value)
const either = words => listing(words).replace(/ and ([^,]*)$/, ' or $1')

/** One test in words, as they would follow "if". */
function sayTest({ field, op, values }) {
  const meta = FIELDS[field]
  if (meta.type === 'flag') {
    if (op === 'in' && new Set(values).size > 1) return `${meta.yes} or not`
    return (op !== '!=') === (values[0] === 'true') ? meta.yes : meta.no
  }
  const words = values.map(value => (FIELDS[value] ? FIELDS[value].say : valueWord(field, value)))
  if (meta.type !== 'number')
    return `${meta.say} ${op === '!=' ? 'is not' : meta.type === 'result' ? '' : 'is'} ${either(words)}`.replace(
      '  ',
      ' ',
    )
  if (field === 'visits' && op === '==' && values[0] === '0') return 'the spark is here for the first time'
  if (field === 'lane_gap' && op === '==' && values[0] === '0') return 'we stand in the same lane'
  const compared = isNumber(values[0])
  const unit = meta.unit && !compared && op !== 'in' ? count(Number(values[0]), meta.unit) : either(words)
  const how = compared
    ? { '==': 'equals', '!=': 'is not', '<': 'is below', '<=': 'is at most', '>': 'is above', '>=': 'is at least' }[op]
    : op === 'in'
      ? 'is'
      : { '==': 'is', '!=': 'is not' }[op] || `is ${COMPARE[op]}`
  return `${meta.say} ${field === 'opp_repeats' ? how.replace(/^is ?/, '') : how} ${unit}`.replace('  ', ' ')
}

export function say(text) {
  const { tests, joins } = read(text)
  return tests.map((test, i) => (i ? (joins[i - 1] === 'or' ? ', or ' : ' and ') : '') + sayTest(test)).join('')
}
/** The short name of a common question, otherwise the whole sentence. */
export const nameOf = text => PRESETS.find(([, test]) => test === text)?.[0] || sentence(say(text))
export const shortOf = text => PRESETS.find(([, test]) => test === text)?.[3]
export const sentence = text => text[0].toUpperCase() + text.slice(1)
