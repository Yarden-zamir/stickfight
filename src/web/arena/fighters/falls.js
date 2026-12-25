import { sec } from '../fight/score.js'
import { TAU, V3, random } from '../lib/math.js'
import { THROW_TIME, calm } from '../lib/ring.js'
import { isBeaten } from './travel.js'

const SIT_UP = 0.32 // when a body on the floor starts to get up
const STANDS = 0.92

/** Hitting the ground, lying there and getting up again. floorClock runs from the thud, null means standing. */
export function createFalls({ show, feel, sound, stage, flashes, sparkles }) {
  function fall(fighter, dt) {
    const landing = show.phase === 'beat' && fighter.fall
    if (show.phase === 'beat' && fighter.event && !landing && show.t > 0.02) fighter.floorClock = null
    if (landing && fighter.floorClock == null && show.t - landing.t > timeToFloor(landing)) {
      fighter.floorClock = 0
      if (!show.paused) thud(fighter, landing)
    }
    if (fighter.floorClock != null && getsUp(fighter)) {
      const before = fighter.floorClock
      fighter.floorClock += dt
      if (before < SIT_UP && fighter.floorClock >= SIT_UP) sound.play('rise')
      if (fighter.floorClock > STANDS) fighter.floorClock = null
    }
    fighter.floorT = fighter.floorClock == null ? 0 : fighter.floorT + dt
  }

  function timeToFloor({ launch, move }) {
    if (launch) return THROW_TIME
    return sec({ fondue: 0.3, sweep: 0.16 }[move] ?? 0.38)
  }

  function getsUp(fighter) {
    if (fighter.stunned || fighter.event?.stunned) return false
    if (fighter.hp > 0 && !isBeaten(fighter)) return true
    return show.phase === 'outro' && show.round.winner === fighter.side && show.t > 0.7 // the winner of a double knockout
  }

  function thud(fighter, { launch }) {
    const { x, z } = fighter.pos
    const beaten = isBeaten(fighter)
    const h = beaten ? 1 : launch ? 0.65 : 0.3
    sound.play('thud', { h }, stage.pan(fighter.pos))
    feel.shakeBy(0.1 + h * 0.3)
    if (!calm) feel.kickSpeed.y -= 4 + h * 9
    flashes.ring(V3(x, 0, z), '#fff', beaten ? 5 : 2.6, { flat: true, life: 0.45 })
    for (let i = 0; i < 16; i++) {
      const a = random(TAU)
      const from = V3(x + Math.cos(a) * 0.5, 0.12, z + Math.sin(a) * 0.5)
      const speed = V3(Math.cos(a) * random(5, 2), random(1.4, 0.3), Math.sin(a) * random(4, 1))
      sparkles.spark(from, speed, '#b9a88f', random(0.9, 0.4), random(0.8, 0.4), 0, 3)
    }
  }

  return { fall }
}
