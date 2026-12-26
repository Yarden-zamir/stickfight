import { sec } from '../fight/score.js'
import { TAU, V3, bell, clamp, easeInOut, lerp } from '../lib/math.js'
import { THROW_TIME, isMelee } from '../lib/ring.js'
import { CURVES } from './keyframes.js'
import { jointAt } from './skeleton.js'

/** A fighter who will not get up from this beat. */
export const isBeaten = fighter => fighter.event?.hp <= 0

/** When a fighter leaves the wind-up: the crossing is always short, whatever the distance. */
export function strikeStart({ event, hitTime, from, contactAt }) {
  if (event.move === 'jump_kick') return hitTime - sec(0.2)
  if (event.move === 'kick') return hitTime - sec(0.14)
  return hitTime - sec(clamp(0.05 + from.distanceTo(contactAt) * 0.022, 0.06, 0.16))
}

/** Moves without a contact: when they set off, and how long they take. */
export const STEPS = {
  dodge: [0.08, 0.1],
  sidestep: [0.07, 0.13],
  fly: [0.12, 0.2],
  nibble: [0.05, 0.16],
}

/** Where a fighter is during a beat: on the way that paths.js planned, plus the ground won and lost by the blows. */
export function createTravel({ show }) {
  /** Is this fighter still going to strike? Then it takes hits without losing its wind-up. */
  const stillStriking = ({ event, blows }) =>
    event &&
    (isMelee(event.move) || event.move === 'fondue') &&
    event.result !== 'stuffed' &&
    blows.some(blow => blow.t > show.t + 0.001 && blow.kind === 'hit')

  function travel(fighter, rival, dt) {
    const { event, push } = fighter
    fighter.spin = fighter.flip = 0
    if (push) {
      const k = 1 - Math.exp(-dt * 22)
      fighter.drift.addScaledVector(push, k)
      push.multiplyScalar(1 - k)
    }
    if (fighter.fall?.launch) beThrown(fighter, rival)
    else if (fighter.hit && !stillStriking(fighter)) reel(fighter)
    else if (isMelee(event.move) && event.result !== 'stuffed') closeIn(fighter, rival)
    else walk(fighter)
  }

  /** Thrown through the air in an arc. A grab holds with both hands first, lifts, then throws. */
  function beThrown(fighter, rival) {
    const { pos, to, fall, event } = fighter
    const grab = fall.move === 'grab'
    const up = grab ? fall.t + sec(0.17) : fall.t
    const u = clamp((show.t - up) / (fall.t + THROW_TIME - up))
    if (grab && show.t < up && rival.joints.h1) {
      const hands = jointAt(rival, 'h1').lerp(jointAt(rival, 'h2'), 0.5)
      pos.set(lerp(pos.x, hands.x, 0.5), Math.max(0, lerp(pos.y, hands.y - 1.75, 0.5)), lerp(pos.z, hands.z, 0.5))
      fighter.held = pos.clone()
      return
    }
    const from = fighter.held || fighter.hitFrom
    const uppercut = fall.move === 'uppercut'
    const height = grab ? 1.1 : uppercut ? 2.6 : isBeaten(fighter) ? 2 : 1.1
    pos.lerpVectors(from, to, grab ? u : 1 - (1 - u) ** 1.7)
    pos.y = to.y > 0.1 ? to.y : lerp(from.y, 0, u * u) + Math.sin(u * Math.PI) * height
    if (u < 1 && !event.splat) fighter.flip = uppercut ? TAU * u : grab ? -TAU * u : 0
    pos.addScaledVector(fighter.drift, 1 - u)
  }

  /** Driven back by a hit. The last hit of the beat decides where it ends. */
  function reel(fighter) {
    const { pos, to, hit, hitFrom } = fighter
    const age = show.t - hit.t
    pos.copy(hitFrom)
    if (hit === fighter.pains.findLast(({ kind }) => kind === 'hit' || kind === 'drop'))
      pos.lerp(to, CURVES.snap(clamp(age / sec(0.26))))
    pos.y = to.y > 0.1 ? to.y : lerp(hitFrom.y, 0, clamp(age / sec(0.24)) ** 2)
    if (hit.move === 'sweep' && !fighter.fall && to.y < 0.1)
      pos.y += bell(show.t, hit.t - 0.001, hit.t + sec(0.27)) * 0.8
    pos.add(fighter.drift)
  }

  /** Loads the blow with a small step back, crosses to the rival, moves from contact to contact, and settles. */
  function closeIn(fighter, rival) {
    const { event, pos, blows, contactAt, hitTime } = fighter
    const { score, t } = show
    const go = strikeStart(fighter)
    const u = clamp((t - go) / (hitTime - go))
    const late = score.both && score.first !== fighter.side
    const base = fighter.from.clone().lerp(fighter.stand, late ? easeInOut((t - 0.02) / 0.2) : 0)
    /** The place from which a contact reaches exactly its target. */
    const placeFor = blow => {
      const away = V3().copy(base).sub(rival.pos).setY(0)
      if (away.lengthSq() < 0.01) away.set(-fighter.face, 0, 0)
      return rival.pos.clone().setY(contactAt.y).addScaledVector(away.normalize(), blow.gap)
    }
    const next = blows.find(blow => t < blow.t)
    const before = blows[(next ? blows.indexOf(next) : blows.length) - 1]
    if (!blows[0]?.gap) pos.lerpVectors(base, contactAt, u ** 1.5)
    else if (!before) pos.lerpVectors(base, placeFor(next), u ** 1.5)
    else if (next) {
      const between = (t - before.t) / Math.max(0.01, next.t - before.t - sec(0.02))
      pos.lerpVectors(fighter.footing, placeFor(next), easeInOut(between))
    } else pos.copy(fighter.footing)

    if (u < 1) {
      const load = t < go ? CURVES.snap(clamp(t / sec(0.16))) : 1 - u ** 1.5
      pos.addScaledVector(V3().copy(base).sub(rival.pos).setY(0).normalize(), 0.2 * load)
    }
    if (event.move === 'jump_kick') pos.y += Math.sin(u * Math.PI) * 1.1
    if (event.move === 'kick') fighter.spin = u < 1 ? -TAU * u * u : 0
    const last = blows.at(-1)?.t ?? hitTime
    if (t <= last) return
    pos.lerp(fighter.to.clone().add(fighter.drift), easeInOut((t - last - sec(0.16)) / 0.24))
    if (event.move === 'uppercut' && event.result === 'hit') pos.y += bell(t, last, last + sec(0.5)) * 1.1
  }

  function walk(fighter) {
    const { event, pos, from, stand, to, hitTime } = fighter
    const { move } = event
    const { t } = show
    const [start, length] = move === 'dash' ? [0.1, 0.07 + from.distanceTo(stand) * 0.02] : (STEPS[move] ?? [0.04, 0.2])
    pos.lerpVectors(from, stand, CURVES.snap(clamp((t - start) / sec(length))))
    if (move === 'sidestep' || move === 'nibble') pos.y += bell(t, start, start + sec(length)) * 0.22
    if (t > hitTime) pos.lerp(to, easeInOut((t - hitTime) / 0.24))
    pos.add(fighter.drift)
  }

  return { travel, stillStriking }
}
