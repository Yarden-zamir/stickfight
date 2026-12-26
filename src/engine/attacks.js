import { COUNTER, HALF } from './constants.js'
import { isAttack, ruleOf } from './fighter.js'

const GROUND = ['low', 'mid']
const AIR = ['high']
const CATCHES_DODGE = ['jab', 'sweep']

/**
 * What one attack does to the target, before speed counts: hit, blocked, parried, dodged or whiff.
 * Fighters are `{ x, z, air }`, `answer` is the move of the target.
 */
export function land(attacker, target, move, answer) {
  const rule = ruleOf(move)
  const defence = ruleOf(answer)
  const lanes = Math.abs(attacker.z - target.z)
  const body = defence.body ?? (target.air ? AIR : GROUND)
  const reached = rule.hits.filter(height => body.includes(height))
  if (Math.abs(attacker.x - target.x) > rule.range || lanes > (rule.wide ?? 0) || !reached.length) return 'whiff'
  if (answer === 'dodge' && !CATCHES_DODGE.includes(move)) return 'dodged'
  const guarded = lanes || rule.kind === 'grab' ? [] : (defence.guards ?? []) // a guard faces forward only
  if (reached.some(height => !guarded.includes(height))) return 'hit'
  return answer === 'parry' ? 'parried' : 'blocked'
}

/** Resolves both attacks from the new positions: results, damage, knockdowns and knockback. */
export function resolveAttacks(turns, heat) {
  for (const { me, foe, move, rival, event } of turns)
    if (isAttack(move)) event.result = land(me, foe, move, rival.move)
  for (const turn of turns) if (slipped(turn)) turn.event.result = 'slipped'
  const late = slowerHit(turns)
  const inOrder = late === turns[0] ? [turns[1], turns[0]] : turns
  for (const turn of inOrder) {
    if (turn.event.result === 'hit') hit(turn, heat, turn === late)
    if (turn.event.result === 'parried') counter(turn.rival, heat)
  }
  for (const { me, pushed } of turns) me.back(pushed)
}

/** Would the attack have landed without the sidestep? */
function slipped({ me, foe, move, rival, oldLane }) {
  if (move !== 'sidestep' || rival.event.result !== 'whiff') return false
  return land(foe, { x: me.x, z: oldLane, air: me.air }, rival.move, move) !== 'whiff'
}

/** The slower one of two attacks that both land, or null. */
function slowerHit(turns) {
  const [a, b] = turns
  if (a.event.result !== 'hit' || b.event.result !== 'hit' || a.rule.speed === b.rule.speed) return null
  return a.rule.speed < b.rule.speed ? a : b
}

/** A late hit does half the damage, without a push or a knockdown. It never arrives if the faster one was a knockout. */
function hit(turn, heat, late) {
  const { me, foe, move, rule, rival, event } = turn
  if (late && turn.hurt >= me.hp) {
    event.result = 'stuffed'
    return
  }
  strike(turn, rule.dmg, { ...me.strength(move), late: late ? HALF : 1, heat })
  if (late) return
  if (me.z !== foe.z) event.flank = true
  rival.pushed = rule.push
  rival.floored = Boolean(rule.stun)
}

function counter(turn, heat) {
  strike(turn, COUNTER, { ...turn.me.strength(turn.move), heat })
  turn.event.result = 'parry'
}

/** Hurts the rival, and leaves the calculation in the beat: the base, and every factor that is not 1. */
function strike({ rival, event }, base, factors) {
  const by = {}
  let damage = base
  for (const name in factors) {
    const factor = factors[name]
    if (factor === 1) continue
    damage *= factor
    by[name] = Math.round(factor * 1000) / 1000 // 1.21, not 1.2100000000000002
  }
  event.dmg = Math.max(1, roundHalfEven(damage))
  event.calc = { base, by }
  rival.hurt += event.dmg
}

/** Rounds to a whole number, and halves to the even one: 2.5 becomes 2, 7.5 becomes 8. */
export function roundHalfEven(value) {
  const down = Math.floor(value)
  const rest = value - down
  if (rest === 0.5) return down + (down % 2)
  return rest < 0.5 ? down : down + 1
}
