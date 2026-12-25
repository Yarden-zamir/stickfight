// The language of conditions: how a test is read, whether it held, and how a sentence says it.
import { title } from './names.js'

// field: icon, whose it is, and how a sentence calls it
export const FIELD = {
  my_hp: ['hp', 'me', 'health'],
  opp_hp: ['hp', 'foe', 'health'],
  my_stamina: ['stamina', 'me', 'stamina'],
  opp_stamina: ['stamina', 'foe', 'stamina'],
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
export const FLAG = f => f === 'my_air' || f === 'opp_air' || f === 'opp_stunned'
export const SIGN = { '==': '=', '!=': '≠', '<=': '≤', '>=': '≥', '<': '<', '>': '>', in: '=' }
const TEST = /^\s*(\w+)\s*(==|!=|<=|>=|<|>|\bin\b)\s*(.+?)\s*$/
export const parse = s =>
  String(s)
    .split(/\s+or\s+/)
    .map(p =>
      p.split(/\s+and\s+/).map(t => {
        const m = TEST.exec(t)
        return m && FIELD[m[1]]
          ? {
              f: m[1],
              op: m[2],
              v: m[3]
                .replace(/^[[(]+|[\])]+$/g, '')
                .split(',')
                .map(x => x.trim().replace(/['"]/g, '')),
            }
          : { raw: t }
      }),
    )
const cast = v => (v === 'true' ? true : v === 'false' ? false : /^-?\d+$/.test(v) ? +v : v)
/** true, false, or undefined when the gate did not look at it. */
export function holds(t, saw) {
  if (!saw || t.raw || saw[t.f] === undefined) return
  const a = saw[t.f]
  const b = t.v.map(v => (FIELD[v] ? saw[v] : cast(v.toLowerCase())))
  if (b[0] === undefined) return
  return {
    '==': () => a === b[0],
    '!=': () => a !== b[0],
    '<': () => a < b[0],
    '>': () => a > b[0],
    '<=': () => a <= b[0],
    '>=': () => a >= b[0],
    in: () => b.includes(a),
  }[t.op]()
}
/** A value as the screen shows it. */
export const num = (f, v) =>
  /power$/.test(f) && Number.isFinite(+v) ? `${+v + 1}k` : f === 'opp_repeats' ? v + '×' : v

const WORDS = {
  '==': 'is',
  '!=': 'is not',
  '<': 'is below',
  '>': 'is above',
  '<=': 'is at most',
  '>=': 'is at least',
  in: 'is',
}
const call = (f, [me, foe]) => {
  const [, who, w] = FIELD[f]
  const own = n => (n === 'me' ? 'my' : n + "'s")
  return who ? `${own(who === 'me' ? me : foe)} ${w}` : w
}
const saying = (t, n) => {
  if (t.raw) return t.raw
  const { f, op, v } = t
  const yes = (op === '!=') !== (v[0].toLowerCase() === 'true')
  const [me, foe] = n
  if (FLAG(f))
    return `${f === 'my_air' ? me : foe} ${f === 'my_air' && me === 'me' ? 'am' : 'is'} ${yes ? '' : 'not '}${FIELD[f][2]}`
  if (f === 'visits')
    return op === '==' && v[0] === '0'
      ? 'the spark has not used this gate yet this round'
      : `earlier visits to this gate: ${SIGN[op]} ${v}`
  if (f === 'opp_repeats') return `beats in a row that ${foe} used the same move: ${SIGN[op]} ${v}`
  if (f === 'lane_gap' && op === '==' && v[0] === '0') return 'both stand in the same lane'
  const list = v.map(x =>
    FIELD[x] ? call(x, n) : /_last$/.test(f) ? (x === 'none' ? 'nothing yet' : title(x)) : num(f, x),
  )
  return `${call(f, n)} ${WORDS[op]} ${list.join(' or ')}`
}
/** A condition as a sentence. names: how to call this fighter and the rival. */
export const sentence = (s, n) =>
  parse(s)
    .map(p => p.map(t => saying(t, n)).join(' and '))
    .join(', or ')
