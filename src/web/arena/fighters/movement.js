import { SPAN, sec } from '../fight/score.js'
import { V3, clamp, lerp, random, shortestTurn } from '../lib/math.js'
import { PACE, SIDES, calm, isMelee, otherSide } from '../lib/ring.js'
import { holdPose } from './keyframes.js'
import { STANCES } from './poses.js'
import { strikeStart } from './travel.js'

/** How heavy a swing sounds, whatever comes of it. */
const HEFT = { jab: 0.2, scrap: 0.4, sweep: 0.35, kick: 0.55, jump_kick: 0.65, uppercut: 0.9, grab: 0.7 }
const BIG_SWINGS = ['kick', 'jump_kick', 'uppercut', 'sweep']
const HOPS = ['dash', 'dodge', 'sidestep', 'fly', 'nibble', 'retreat']
const DUST = '#cdbfae'

/** Moves both fighters by one step: where they are, which pose they take, what trails behind them. */
export function createMovement({
  show,
  fighters,
  sound,
  stage,
  flashes,
  sparkles,
  rubble,
  bodies,
  travels,
  falls,
  choreography,
  gear,
}) {
  const { pan } = stage
  const { ring } = flashes
  const { spark } = sparkles
  const { contactPoint, drawBodies } = bodies

  function moveFighters(dt) {
    for (const side of SIDES) moveFighter(fighters[side], fighters[otherSide(side)], dt)
    drawBodies(dt)
    for (const side of SIDES) gear.draw(fighters[side], dt)
  }

  function moveFighter(fighter, rival, dt) {
    const { event } = fighter
    const { t } = show
    let vanished = false
    fighter.planted = true
    if (show.phase === 'beat' && event) {
      travels.travel(fighter, rival, dt)
      vanished = ['dash', 'dodge'].includes(event.move) && t > 0.07 && t < 0.18 && !calm
      playMoveSounds(fighter)
      gatherPower(fighter, dt)
      leaveTraces(fighter, dt)
      fighter.planted = standsFirm(fighter)
      reachForTarget(fighter, rival, dt)
    } else {
      fighter.reach = 0
      if (show.phase === 'route') footwork(fighter, dt)
      if (show.phase === 'outro') {
        fighter.pos.y = lerp(fighter.pos.y, 0, clamp(dt * 7))
        fighter.planted = show.round.winner === fighter.side || !show.round.ko
      }
    }
    fighter.group.visible = !vanished
    gear.drawZone(fighter)
    const toRival = Math.atan2(-(rival.pos.z - fighter.pos.z), rival.pos.x - fighter.pos.x)
    if (!fighter.flip) fighter.yaw += shortestTurn(fighter.yaw, toRival) * clamp(dt * 12)
    falls.fall(fighter, dt)
    if (fighter.floorClock != null) fighter.planted = false
    takePose(fighter, dt)
    fighter.golden = lerp(fighter.golden, isGolden(fighter) ? 1 : 0, clamp(dt * 7))
  }

  function takePose(fighter, dt) {
    const [name, seconds, curve, turn = 0, extra, id] = choreography.choosePose(fighter)
    const breath = Math.sin(show.clock * 2.1 + (fighter.side === 'a' ? 0 : 2))
    const calmPose = ['idle', 'hover', 'face', 'dizzy'].includes(name)
    const strained = name === 'charge' || name === 'fondue0'
    const alive = calmPose
      ? [0.8, 1.3, -2, 2, -1.6, 2, 0, 0, 0, 0, 0, 2].map(angle => breath * angle)
      : [0, strained ? Math.sin(show.clock * 70) * 1.6 : 0]
    holdPose(fighter, name, seconds, curve, turn, alive, dt, extra, id)
  }

  /** The golden form: after a limit break, with a lot of power, and for the winner. */
  function isGolden({ side, hp, brokeLimit, power }) {
    if (show.phase === 'end') return !show.match.winner || show.match.winner === side
    if (show.phase === 'outro') return show.round.winner === side
    return show.phase !== 'intro' && hp > 0 && (brokeLimit || power >= 7)
  }

  /** Sounds that belong to a move itself, whether it lands or not. They start early enough to peak with the blow. */
  function playMoveSounds(fighter) {
    const { side, event, blows, pos } = fighter
    const { move } = event
    const once = (key, at, ...what) => show.cue(key + side, at, () => sound.play(...what))

    if (['dash', 'jump_kick', 'dodge'].includes(move))
      show.cue('v' + side, 0.05, () => {
        sound.play(move === 'dash' ? 'dash' : 'vanish')
        ring(V3(pos.x, pos.y + 1.7, pos.z), '#fff', 1.7, { life: 0.25 })
      })
    if (isMelee(event))
      for (const { i, t, of, last } of blows) {
        const early = of > 1 ? 0.09 : 0.16
        const h = of > 1 && !last ? 0.12 : HEFT[move] || 0.3
        show.cue('s' + side + i, t - sec(early), () =>
          sound.play('swing', { h, d: early / show.speed / PACE }, pan(pos)),
        )
      }
    if (move === 'fly') once('u', 0.1, 'dash')
    if (move === 'sidestep' || move === 'nibble') once('u', 0.03, 'swing')
    if (move === 'cheese_throw' && event.result !== 'stuffed')
      for (const { i, t } of blows) once('c' + i, t - sec(0.26), 'blast')
  }

  /** Powering up and the beam of the fondue: a rising sound, and pebbles that rise with it. */
  function gatherPower({ side, event, blows, hitTime, pos }, dt) {
    const { move, result } = event
    const seconds = beats => Math.min(4, (beats * SPAN) / show.speed / PACE) // for the listener
    const pebbles = rate => Math.random() < dt * rate && rubble.levitate(pos.x, pos.z)
    if (move === 'charge' || move === 'rest') {
      show.cue('r' + side, 0.03, () => sound.play('power'))
      pebbles(50)
    }
    if (move !== 'fondue' || result === 'stuffed') return
    const last = blows.at(-1)?.t ?? hitTime
    show.cue('f' + side, 0, () => sound.play('charge', seconds(hitTime)))
    if (show.t < hitTime) pebbles(70)
    show.cue('b' + side, hitTime - 0.03, () => sound.play('beam', seconds(last + 0.1 - hitTime)))
  }

  /** Dust behind a dash, a streak behind a flying body, skidding heels. */
  function leaveTraces(fighter, dt) {
    const { event, pos, face, push } = fighter
    const { move } = event
    const { t } = show

    if (move === 'dash' && t < 0.28)
      for (let i = 0; i < 2; i++)
        spark(
          V3(pos.x, pos.y + 0.15, pos.z + random(0.4, -0.4)),
          V3(-face * random(6, 2), random(3), random(1, -1)),
          DUST,
          0.5,
          0.5,
          0,
        )
    if (fighter.fall?.launch && fighter.floorClock == null)
      spark(V3(pos.x, pos.y + 1.4, pos.z), V3(random(1, -1), random(1, -1), random(1, -1)), '#ffffff', 0.5, 0.35, 0)
    if (push?.lengthSq() > 0.004 && pos.y < 0.1 && !show.paused)
      spark(
        V3(pos.x, 0.1, pos.z + random(0.3, -0.3)),
        V3(random(1, -1), random(1.2, 0.3), random(1, -1)),
        DUST,
        0.5,
        0.5,
        0,
        3,
      )
  }

  /** Whether the feet hold their place on the ground, or go with the body. */
  function standsFirm(fighter) {
    const { event, hit, blows, hitTime } = fighter
    const { move } = event
    const { t } = show
    if (fighter.fall || (HOPS.includes(move) && t < 0.3) || (move === 'stunned' && t < 0.2)) return false
    if (hit?.move === 'sweep' && t < hit.t + sec(0.28)) return false
    if (!isMelee(event) || hit || t <= strikeStart(fighter) - 0.02) return true
    const last = blows.at(-1)?.t ?? hitTime
    return t >= (BIG_SWINGS.includes(move) ? last + 0.3 : hitTime - 0.01)
  }

  /** Around a contact the limb is pulled exactly onto its target, and let go right after. */
  function reachForTarget(fighter, rival, dt) {
    const { t } = show
    const contact = fighter.blows.find(
      blow =>
        blow.kind !== 'miss' &&
        blow.kind !== 'caught' &&
        t >= blow.t - sec(0.015) &&
        t < blow.t + sec(blow.last ? 0.06 : 0.04),
    )
    if (contact && isMelee(fighter.event)) {
      fighter.landing = contact
      fighter.reach = 1
      fighter.aim = contactPoint(fighter, rival, contact)
    } else fighter.reach = lerp(fighter.reach, 0, clamp(dt * 30))
  }

  /** Between blows nobody stands still: fighters drift around their spot, change their stance and keep their distance alive. */
  function footwork(fighter, dt) {
    if (fighter.stunned || fighter.floorClock != null) return
    fighter.wanderFor = (fighter.wanderFor || 0) - dt
    if (fighter.wanderFor <= 0) {
      const roll = fighter.dice || Math.random
      fighter.wanderFor = 0.28 + roll() * 0.34
      fighter.wander = V3((roll() * 2 - 1) * 0.42, 0, (roll() * 2 - 1) * 0.3)
      if (roll() < 0.6) {
        fighter.stance = STANCES[Math.floor(roll() * STANCES.length)]
        fighter.stanceN = (fighter.stanceN || 0) + 1
      }
    }
    const goal = (fighter.to || fighter.pos).clone().add(fighter.wander)
    if (fighter.to?.y > 0.1) goal.y += Math.sin(show.clock * 2 + (fighter.side === 'a' ? 0 : 2)) * 0.16
    fighter.pos.lerp(goal, 1 - Math.exp(-dt * 3.4))
  }

  return { moveFighters }
}
