// Of the rules. Matches remember it, so that old ones are explained the way they were fought.
export const VERSION = 6 // 6 only gave every match its own time per turn
/** The first version whose matches still play today, by the moves of their time. */
export const OLDEST = 3

// A match
export const ROUNDS = 6
export const WEDGES = [1, 1, 2, 2, 3, 3]
export const KO_BONUS = 1

// A round
export const BEATS = 16
export const HP = 100
export const ARENA = 12 // tiles run from 0 to ARENA
export const LANE = 1 // lanes run from -LANE to LANE, both fighters start in the middle one
export const START_TILES = [4, 8]

// Meltdown: every blow, counter and boo of the last beats is multiplied. If nobody is down after that, overtime follows.
export const HEAT = [1.5, 2, 2.5, 3]
export const OVERTIME = 4
export const OVERHEAT = 4

// The crowd allows this many passive beats in a row, then throws cheese for BOO damage.
export const PATIENCE = 3
export const HOT_PATIENCE = 1
export const BOO = 5

// Damage
export const COUNTER = 10 // what a parry strikes back
export const HALF = 0.5 // for an attack that lands after a faster one, and for a move used again too soon
export const TIRED = 0.25 // for a move used too soon again and again, never less
export const FRESH = 4 // beats a move needs before it is at full strength again

// Power
export const MAX_POWER = 9
export const POWER_HIT = 0.07 // damage that every power level adds
export const CHARGE = 6
export const LIMIT_HP = 40 // limit break: once per round, when hurt to this HP or less
export const LIMIT_POWER = 3

export const NIBBLE = 20
export const DIVE = 2 // tiles a flying fighter covers when it dives into a melee attack

// The board
export const COLS = 4
export const ROWS = 3
export const START = 'A2'
export const FIRST = 4 // cards in round one
export const EACH = 3 // cards in every later round
export const GATES = 1 // free gates in every round, on top of the cards
export const MAX_BRANCHES = 3
export const MAX_TESTS = 4 // in one condition
export const MAX_TEST_LENGTH = 160 // characters of a condition
export const MAX_NAME_LENGTH = 24 // characters of the name of a card
export const SIDES = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

// `kind`: strike, grab, throw and ult are attacks, the others are guard, move, exposed and snack.
// Heights decide who hits whom: an attack lands if it hits a height the target is at and does not guard.
// On the ground a body is low and mid, in the air it is high. A move with its own `body` puts the fighter there.
export const MOVES = freeze({
  jab: {
    kind: 'strike',
    dmg: 9,
    range: 2,
    speed: 5,
    push: 0,
    hits: ['mid'],
    text: 'The fastest attack. Also catches a dodge that is still in range.',
  },
  sweep: {
    kind: 'strike',
    dmg: 7,
    range: 2,
    speed: 2,
    push: 0,
    stun: true,
    hits: ['low'],
    text: 'Low kick that knocks down: the target loses its next beat. Goes under parry. Also catches a dodge that is still in range.',
  },
  kick: {
    kind: 'strike',
    dmg: 9,
    range: 3,
    speed: 3,
    push: 1,
    wide: 1,
    hits: ['mid'],
    text: 'Roundhouse: also reaches one lane to the side, so it catches a sidestep.',
  },
  jump_kick: {
    kind: 'strike',
    dmg: 13,
    range: 2,
    speed: 2,
    push: 0,
    leap: 3,
    hits: ['mid'],
    text: 'Leaps up to 3 forward, then hits. The way in from afar.',
  },
  uppercut: {
    kind: 'strike',
    dmg: 24,
    range: 2,
    speed: 1,
    push: 2,
    hits: ['mid', 'high'],
    text: 'The hardest punch, and a slow one. Reaches fliers.',
  },
  grab: {
    kind: 'grab',
    dmg: 13,
    range: 2,
    speed: 2,
    push: 2,
    hits: ['mid'],
    text: 'Ignores block and parry.',
  },
  cheese_throw: {
    kind: 'throw',
    dmg: 11,
    range: 12,
    speed: 1,
    push: 0,
    hits: ['mid', 'high'],
    text: 'A volley of ki cheese across the whole ring. Reaches fliers.',
  },
  fondue: {
    kind: 'ult',
    dmg: 24,
    range: 12,
    speed: 0,
    push: 3,
    uses: 1,
    hits: ['mid', 'high'],
    text: 'Ultimate beam across the whole ring, as hard as the hardest punch and the slowest attack of all. Once per round. Reaches fliers. A block stops it and a parry strikes back.',
  },
  block: {
    kind: 'guard',
    step: 1,
    guards: ['low', 'mid', 'high'],
    text: 'Push 1 forward behind a shield that stops everything but a grab.',
  },
  parry: {
    kind: 'guard',
    step: 1,
    guards: ['mid', 'high'],
    text: `Slide 1 forward into a counter: the attacker deals nothing, takes ${COUNTER}. Loses to grab and to what comes in low.`,
  },
  dodge: {
    kind: 'guard',
    step: -1,
    text: 'Steps back 1 first, then avoids everything except a jab or sweep that still reaches.',
  },
  dash: { kind: 'move', step: 3, text: "Move up to 3 forward and into the opponent's lane." },
  sidestep: {
    kind: 'move',
    step: 1,
    text: "Circle: one lane sideways, off the opponent's line, and 1 tile forward. Does not play when no lane is free.",
  },
  fly: {
    kind: 'move',
    body: ['high'],
    text: 'Take off. You stay in the air until you attack, get hit or are stunned.',
  },
  charge: { kind: 'exposed', text: `Power up: +${CHARGE} power for the rest of the round.` },
  nibble: {
    kind: 'snack',
    uses: 2,
    step: -1,
    text: `Flip 1 back and eat magic cheese: heal ${NIBBLE}. Twice per round. Any damage this beat cancels the heal.`,
  },
  scrap: {
    kind: 'strike',
    dmg: 7,
    range: 2,
    speed: 1,
    push: 0,
    step: 2,
    hits: ['mid'],
    auto: true,
    text: "Free. Rushes up to 2 forward into the opponent's lane and swings.",
  },
})

/** What a move was like up to a version of the rules. */
const BEFORE = [
  {
    upTo: 4,
    moves: {
      fondue: {
        kind: 'ult',
        dmg: 40,
        range: 2,
        speed: 0,
        push: 3,
        uses: 1,
        hits: ['low', 'mid', 'high'],
        text: 'Ultimate beam, the slowest attack. Once per round. Goes under parry and reaches fliers. Short: it needs a rival who is right in front of you, and does not lunge like a close attack.',
      },
    },
  },
]
const BOOKS = Object.fromEntries(
  Array.from({ length: VERSION - OLDEST + 1 }, (_, i) => OLDEST + i).map(version => [
    version,
    freeze(Object.assign({ ...MOVES }, ...BEFORE.filter(({ upTo }) => version <= upTo).map(({ moves }) => moves))),
  ]),
)
/** The moves of a version, or undefined if its matches can only be watched. */
export const movesOf = version => BOOKS[version]

/** The moves a card can hold: all but the free one on START. */
export const CARDS = Object.keys(MOVES).filter(move => !MOVES[move].auto)

/** The last regular beats, where every blow counts more. Beats count from 1. */
export const isMeltdown = beat => beat > BEATS - HEAT.length && beat <= BEATS
export const isOvertime = beat => beat > BEATS

export const otherSeat = seat => (seat === 'a' ? 'b' : 'a')

/** How much damage is multiplied on this beat. */
export function heat(beat) {
  if (isOvertime(beat)) return OVERHEAT
  return isMeltdown(beat) ? HEAT[beat - (BEATS - HEAT.length) - 1] : 1
}

/** How many passive beats in a row the crowd forgives on this beat. */
export function patience(beat) {
  if (isOvertime(beat)) return 0
  return isMeltdown(beat) ? HOT_PATIENCE : PATIENCE
}

function freeze(value) {
  if (typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}
