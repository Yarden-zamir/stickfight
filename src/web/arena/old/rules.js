// How a rulebook explains a match with older rules: their numbers, their texts, and stamina.
import { icon, title } from '../../rulebook/index.js'

/** The rules of the time of a match, with their numbers. */
export async function numbersOf({ rules = 1 }) {
  const answer = await fetch(`/rules/${rules}.json`)
  if (!answer.ok) throw new Error(`rules ${rules}: ${answer.status}`)
  return answer.json()
}

/** Resolves with the arguments for rulebook.use(). */
export async function rulesOf(match) {
  const rules = await numbersOf(match)
  rules.power.charge = 1
  if (!match.old.moods) {
    rules.patience = 2
    rules.meltdown.patience = 0
  }
  if (match.start) changeStart(rules, match.start)
  return [rules, DIALECT]
}

/** What the START card did when this match was fought. */
function changeStart(rules, { dmg, stamina }) {
  const { scrap } = rules.moves
  rules.scrap_stamina = stamina
  scrap.dmg = dmg
  scrap.text = scrap.text.replace(/ If it lands:.*/, stamina ? ` If it lands: +${stamina} stamina.` : '')
}

const stat = (value, label) =>
  `<span class="st" data-t="stamina" aria-label="${label}">${icon('stamina')}<b>${value}</b></span>`

/** Conditions of old cards also read stamina. */
const TEST = /^\s*(\w+)\s*(==|!=|<=|>=|<|>|\bin\b)\s*(.+?)\s*$/
const FIELDS = {
  my_stamina: ['stamina', 'me', 'stamina'],
  opp_stamina: ['stamina', 'foe', 'stamina'],
}

/** Like parseCondition of the engine, for conditions that were checked when their match was fought. */
function parse(text) {
  const value = word => ({ true: true, false: false })[word] ?? (/^-?\d+$/.test(word) ? Number(word) : word)
  const test = part => {
    const [, field, op, written] = TEST.exec(part)
    if (/^(my|opp)_(hp|stamina|power)$/.test(written)) return { field, op, other: written }
    const words = written.replace(/[[\]()'"]/g, '').split(',')
    return { field, op, values: words.map(word => value(word.trim())) }
  }
  return { either: text.split(/\s+or\s+/).map(tests => tests.split(/\s+and\s+/).map(test)) }
}

/** wall_splat and max_hit are only in the first rules. */
const GLOSSARY = {
  stamina: r => [
    'stamina',
    'Stamina',
    `Moves cost stamina. A round starts with ${r.start.stamina}, ${r.start.regen_per_beat} come back after every beat, and ${r.start.max_stamina} is the most you can hold. Without enough for a card, the spark passes it by.`,
  ],
  lane: r => [
    'lane',
    'Lanes',
    `The ring has ${r.start.lanes} lanes, side by side. Most attacks only reach the same lane. The lane gap says how many lanes apart the fighters are. ${title('sidestep')} leaves the lane, ${title('dash')} and ${title('jump_kick')} come back into it. A hit from another lane is a flank.`,
  ],
  air: r => [
    'air',
    'Flying',
    `After ${title('fly')} a fighter stays up until a dive, a hit or a stun. From the ground only ${title('uppercut')}, ${title('jump_kick')}, ${title('cheese_throw')} and ${title('fondue')} reach a flier.${r.wall_splat ? ' Flying costs 1 stamina of recovery per beat.' : ''}`,
  ],
  height: () => [
    'height',
    'Height',
    `An attack lands if it hits a height the target is at and does not guard. On the ground a fighter is low and in the middle. In the air, and during a ${title('jump_kick')}, only high. The lit bars show what a move hits, blue bars what it guards.`,
  ],
  wall: r => [
    'wall',
    'Room behind',
    `Free tiles between a fighter and the wall. ${r.wall_splat ? `Being pushed into the wall is a wall splat: ${r.wall_splat} extra damage.` : 'The wall stops a push.'}`,
  ],
  stunned: () => [
    'stunned',
    'Down',
    `A fighter who is down loses the next beat. ${title('sweep')} and ${title('parry')} do this. Afterwards nobody can be put down again for two beats.`,
  ],
  damage: r => [
    'damage',
    'Damage',
    `Base damage of a hit. Power${r.max_hit ? ', a flank, a dive' : ''} and the meltdown raise it, wear lowers it.${r.max_hit ? ` Before the meltdown one blow never takes more than ${r.max_hit}.` : ''}`,
  ],
  speed: () => [
    'speed',
    'Speed',
    'If both attacks would hit, the faster one lands and the slower one is stuffed. Equal speed trades blows.',
  ],
  stuffed: () => [
    'speed',
    'Stuffed',
    `An attack that never came out, because a faster one landed first. ${title('uppercut')} is armored and cannot be stuffed.`,
  ],
  push: r => [
    'push',
    'Push',
    `Tiles the target flies back.${r.wall_splat ? ` Into the wall it costs ${r.wall_splat} extra damage.` : ''}`,
  ],
  flank: r => [
    'flank',
    'Flank',
    `A hit from another lane. It goes around a guard${r.wall_splat ? ' and deals 1.2 times the damage' : ''}.`,
  ],
  dive: r => [
    'dive',
    'Dive',
    `A close attack out of the air at someone on the ground. It covers 2 tiles${r.wall_splat ? ', deals 1.35 times the damage' : ''} and ends the flight.`,
  ],
  wear: () => [
    'wear',
    'Tired',
    'Using a move again with at most one other beat in between costs it 25% damage each time, down to 40%. Mix three or more moves.',
  ],
  limit: r => [
    'power',
    'Limit break',
    `The first time in a round that damage leaves a fighter at ${r.power.limit_break_hp} health or less, they gain ${r.power.limit_break_power} power and ${r.power.limit_break_stamina} stamina, and their hair turns gold.`,
  ],
}

const DIALECT = {
  parse,
  fields: FIELDS,
  glossary: GLOSSARY,
  terms: [
    ['stamina', 'stamina'],
    ['wall splat', 'wall'],
  ],
  names: { wear: 'Wear' },
  playedLike: { rest: 'charge', retreat: 'charge' },
  badge: (move, { moves }) => (moves[move]?.cost == null ? '' : `<i>${icon('stamina')}${moves[move].cost}</i>`),
  statsBefore: (move, { moves }, all) => (all && move !== 'scrap' ? stat(moves[move].cost, 'cost') : ''),
  statsAfter(move, { scrap_stamina: back }) {
    if (move === 'charge') return stat('+3', 'stamina')
    return move === 'scrap' && back ? stat('+' + back, 'stamina when it lands') : ''
  },
  startNote: ({ scrap_stamina: back }) => (back ? `${icon('stamina')} <b>+${back}</b> if it lands` : ''),
}
