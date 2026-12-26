import * as C from './constants.js'
import { FIELDS, OPERATORS } from './conditions.js'

/** All rules as one JSON object, for agents and for explaining old matches. */
export function rules(version = C.VERSION) {
  return {
    goal: `Win the Big Cheese: hold more cheese wedges than your opponent after ${C.ROUNDS} rounds.`,
    version,
    rounds: C.ROUNDS,
    beats_per_round: C.BEATS,
    half: C.HALF,
    tired: C.TIRED,
    fresh: C.FRESH,
    cards_per_round: { first: C.FIRST, later: C.EACH, free_gates: C.GATES },
    max_conditions: C.MAX_BRANCHES,
    wedges_by_round: C.WEDGES,
    ko_bonus: C.KO_BONUS,
    patience: C.PATIENCE,
    boo: C.BOO,
    start: {
      hp: C.HP,
      distance: C.START_TILES[1] - C.START_TILES[0],
      arena: C.ARENA + 1,
      lanes: 2 * C.LANE + 1,
    },
    power: {
      start: 'round - 1',
      max: C.MAX_POWER,
      damage_per_level: C.POWER_HIT,
      limit_break_hp: C.LIMIT_HP,
      limit_break_power: C.LIMIT_POWER,
      charge: C.CHARGE,
    },
    meltdown: {
      first_beat: C.BEATS - C.HEAT.length + 1,
      damage: C.HEAT,
      patience: C.HOT_PATIENCE,
      overtime_patience: 0,
      overtime_beats: C.OVERTIME,
      overtime_damage: C.OVERHEAT,
    },
    moves: C.movesOf(version),
    fields: FIELDS,
    operators: OPERATORS,
    cards: C.CARDS,
    board: {
      columns: C.COLS,
      rows: C.ROWS,
      start: C.START,
      directions: Object.keys(C.SIDES),
      max_branches: C.MAX_BRANCHES,
      max_tests: C.MAX_TESTS,
    },
  }
}
