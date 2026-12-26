import { ARENA, FRESH, HALF, HP, LANE, MAX_POWER, POWER_HIT, TIRED, VERSION, movesOf } from './constants.js'
import { Spark } from './spark.js'

const ATTACKS = ['strike', 'grab', 'throw', 'ult']
const STUNNED = { kind: 'stunned' }
const IDLE = { kind: 'idle' } // only a puppet stands still

let moves = movesOf(VERSION)
/** The next round goes by the moves of this version. A round is fought in one go, so two never mix. */
export function fightBy(version) {
  moves = movesOf(version)
  if (!moves) throw new RangeError(`no fights with rules ${version}`)
}

export const ruleOf = move => (move === 'stunned' ? STUNNED : move === 'idle' ? IDLE : moves[move])
export const isAttack = move => ATTACKS.includes(ruleOf(move).kind)
/** Close attacks: they lunge when they start out of range. */
export const isMelee = move => ['strike', 'grab'].includes(moves[move]?.kind)
const isGuard = move => moves[move]?.kind === 'guard'

/** One side of a round: where it stands, how it feels, and what it remembers. */
export class Fighter {
  constructor(cards, x, face, round) {
    this.spark = new Spark(cards)
    this.x = x
    this.face = face // 1 looks to higher tiles, -1 to lower ones
    this.z = 0 // the lane
    this.air = false
    this.hp = HP
    this.raw = HP // like hp, but goes below zero: that settles a double knockout
    this.dealt = 0
    this.power = round - 1
    this.limitBroken = false
    this.stunned = false
    this.immune = 0 // beats without another stun
    this.passive = 0 // passive beats in a row
    this.last = 'none'
    this.result = 'none'
    this.worked = true
    this.repeats = 0 // how often in a row it used the last move
    this.uses = {}
    this.wear = {} // by move: the beat of its last use, and how often in a row it came too soon
  }

  /** The lane a sidestep leads to: to its own right first, never into the lane of the rival. null when none is free. */
  freeLane(rival) {
    const lanes = [this.z + this.face, this.z - this.face]
    return lanes.find(z => Math.abs(z) <= LANE && z !== rival.z) ?? null
  }

  /** Why this move is impossible right now, or null. */
  whyNot(move, rival) {
    if (isGuard(move) && isGuard(this.last)) return 'guarded last beat'
    if (this.uses[move] >= moves[move].uses) return 'no uses left'
    if (move === 'sidestep' && this.freeLane(rival) === null) return 'no free lane'
    if (move === 'fly' && this.air) return 'already flying'
    return null
  }

  wall() {
    return this.face > 0 ? this.x : ARENA - this.x
  }

  /** Everything a condition can look at. A gate adds its own `visits`. */
  view(rival, beat, round) {
    return {
      beat,
      round,
      distance: Math.abs(this.x - rival.x),
      lane_gap: Math.abs(this.z - rival.z),
      my_air: this.air,
      opp_air: rival.air,
      my_hp: this.hp,
      opp_hp: rival.hp,
      hp_lead: this.hp - rival.hp,
      my_power: this.power,
      opp_power: rival.power,
      my_wall: this.wall(),
      opp_wall: rival.wall(),
      my_last: this.last,
      opp_last: rival.last,
      my_result: this.result,
      opp_result: rival.result,
      opp_repeats: rival.repeats,
      visits: 0,
      opp_stunned: rival.stunned,
    }
  }

  choose(rival, beat, round, explain) {
    if (this.stunned)
      return explain ? { move: 'stunned', card: null, path: [], could: [] } : { move: 'stunned', card: null, path: [] }
    return this.spark.run({
      worked: this.worked,
      view: this.view(rival, beat, round),
      whyNot: move => this.whyNot(move, rival),
      explain,
    })
  }

  /** Remembers that a move is used on this beat. */
  use(move, beat) {
    this.repeats = move === this.last ? this.repeats + 1 : 1
    this.uses[move] = (this.uses[move] ?? 0) + 1
    const before = this.wear[move]
    const tooSoon = before && beat - before.beat <= FRESH
    this.wear[move] = { beat, times: tooSoon ? before.times + 1 : 0 }
  }

  /** What the damage of a move is multiplied with, because of power and wear. */
  strength(move) {
    return { power: 1 + POWER_HIT * this.power, wear: Math.max(TIRED, HALF ** this.wear[move].times) }
  }

  back(tiles) {
    this.x = Math.max(0, Math.min(ARENA, this.x - tiles * this.face))
  }

  gainPower(levels) {
    this.power = Math.min(MAX_POWER, this.power + levels)
  }
}
