import { snapToPose } from '../fighters/keyframes.js'
import { blowPose, flinchAngles, painPose } from '../fighters/poses.js'
import { chestAt, jointAt } from '../fighters/skeleton.js'
import { V3, clamp } from '../lib/math.js'
import { GOLD, calm, isMelee, otherSide, tileX } from '../lib/ring.js'

const LIFT = { uppercut: 1.1, grab: 0.5, sweep: -0.25, jump_kick: -0.1 } // how much of the force goes up

/** Plays the contacts of a score: the only place where a blow becomes damage, light, sound and pain. */
export function createContacts({
  show,
  feel,
  fighters,
  sound,
  stage,
  sparkles,
  flashes,
  rubble,
  bodies,
  travels,
  movement,
  director,
  pops,
  words,
  impact,
}) {
  const { burst, spray } = sparkles
  const { star, orb, ring } = flashes
  const { debris, crater } = rubble
  const { pan } = stage
  const { moveFighters } = movement
  const { contactPoint, missingReach } = bodies
  const above = ({ pos }, height) => V3(pos.x, pos.y + height, pos.z)
  const freeze = seconds => (feel.freeze = Math.max(feel.freeze, seconds))

  function playContact(blow) {
    const victim = fighters[blow.to]
    const striker = fighters[blow.by] // nobody when the crowd throws
    const force = striker ? victim.pos.clone().sub(striker.pos).setY(0).normalize() : V3(0, 0, 1)
    if (force.lengthSq() < 0.5) force.set(striker?.face || 1, 0, 0)
    const top = above(victim, 4)
    const weight = impact.weightOf(blow.last ? Math.max(blow.n, blow.total * 0.85) : blow.n) * (blow.last ? 1 : 0.8)

    takeHealth(victim, blow)
    if (blow.limb && blow.kind !== 'miss' && isMelee(striker.event.move)) takeStrikePose(striker, victim, blow)
    if (blow.kind === 'hit' || blow.kind === 'block') pleaseFans(striker, weight)
    KINDS[blow.kind]?.({ blow, striker, victim, force, weight })

    if (show.lastBlow && blow.ends && victim.event.hp <= 0) feel.slowMotion = 0.3
    else if (blow.last && blow.total >= 24 && blow.kind === 'hit' && director.drama() > 0.4) feel.slowMotion = 0.5 // the heaviest blows get a breath of slow motion
    if (blow.n) words.popNumbers(blow, victim, top)
    if (blow.kind === 'miss' && !blow.i && !striker.hit) words.popMiss(blow, striker, victim, top)
  }

  /** Health only reaches what the engine said with the last contact of the beat, and never 0 before. */
  function takeHealth(victim, { n, ends }) {
    if (!n) return
    const { hp } = victim.event
    victim.hp = ends && hp <= 0 ? 0 : Math.max(ends ? hp : 1, victim.hp - n)
  }

  /** The striker is in the pose of the contact at once, standing where the limb just reaches. */
  function takeStrikePose(striker, victim, blow) {
    const [name, turn] = blowPose(blow)
    striker.landing = blow
    snapToPose(striker, name, turn, null, 'c' + blow.i)
    striker.footing = striker.pos.clone()
    if (!blow.gap) return
    const away = V3().copy(striker.pos).sub(victim.pos).setY(0)
    if (away.lengthSq() < 0.01) away.set(-striker.face, 0, 0)
    striker.footing.copy(victim.pos).setY(striker.pos.y).addScaledVector(away.normalize(), blow.gap)
    if (blow.move === 'jump_kick') striker.footing.y = striker.contactAt.y
  }

  /** A real attack makes the fans happy, and the cheese comes off. */
  function pleaseFans(striker, weight) {
    if (striker.cheesed) {
      striker.cheesed = false
      burst(jointAt(striker, 'head'), 16, [GOLD, '#ffe98a'], 7)
    }
    feel.fans[striker.side] = Math.min(1.3, feel.fans[striker.side] + 0.2 + weight * 0.8)
  }

  /** The victim goes with the blow from where it stands. */
  function strikeDown(victim, blow, pose, turn, extra, id) {
    victim.hit = blow
    victim.hitFrom = victim.pos.clone().sub(victim.drift)
    snapToPose(victim, pose, turn, extra, id)
  }

  const partOf = (victim, { part }) => (part === 'head' ? jointAt(victim, 'head') : chestAt(victim))
  const flinch = (blow, scale) => ({ t: 0, v: flinchAngles(blow, scale) })

  function playHit({ blow, striker, victim, force, weight }) {
    const { event } = striker
    const close = blow.limb && isMelee(event.move)
    if (travels.stillStriking(victim)) victim.flinch = flinch(blow, 1 + weight * 0.6)
    else {
      const [pain, turn, extra] = painPose(blow)
      victim.floorClock = null
      victim.floor = 'down'
      strikeDown(victim, blow, pain, turn, extra, 'h' + blow.i)
      if (blow.of > 1) victim.flinch = flinch(blow, blow.last ? 0.3 : 0.55)
      if (blow.launch || (blow.ends && (victim.event.stunned || victim.event.hp <= 0))) victim.fall = blow
    }
    victim.struck = 0.04 + weight * 0.07
    // Both travel: a flurry drives its victim back.
    if (!blow.launch && blow.move !== 'fondue')
      victim.push = (victim.push || V3()).addScaledVector(force, blow.last ? 0.2 + weight * 0.3 : 0.13)
    moveFighters(0)
    if (close && blow.move !== 'sweep' && striker.footing) {
      // Step in by exactly what is missing.
      const short = Math.min(0.7, missingReach(striker, victim, blow))
      if (short > 0.01) {
        striker.footing.addScaledVector(force, short)
        moveFighters(0)
      }
    }
    moveFighters(0)
    const point = close ? (striker.aim || contactPoint(striker, victim, blow)).clone() : partOf(victim, blow)
    const light = blow.of > 1 && !blow.last
    impact[light ? 'lightBlow' : 'heavyBlow'](point, {
      weight,
      color: event.move === 'fondue' || event.move === 'cheese_throw' ? GOLD : striker.color || GOLD,
      force: directionOf(blow, striker, force),
      move: blow.counter ? 'jab' : blow.move,
      source: blow.by + blow.i,
      big: blow.last && blow.total >= 18,
    })
  }

  /** Uppercuts lift, dives press down, hooks go sideways. */
  function directionOf({ move, part, side }, { event, yaw }, force) {
    const direction = force.clone()
    direction.y = event.dive ? -0.8 : (LIFT[move] ?? (part === 'chest' ? 0.05 : 0.2))
    if (side && move === 'jab') direction.z += side * 0.5 * (Math.cos(yaw) >= 0 ? 1 : -1)
    return direction.normalize()
  }

  function playBlock({ blow, striker, victim, force, weight }) {
    snapToPose(victim, 'brace', 6 + blow.side * 14, null, 'g' + blow.i)
    moveFighters(0)
    moveFighters(0)
    const close = blow.limb && isMelee(striker.event.move)
    const point = close
      ? (striker.aim || contactPoint(striker, victim, blow)).clone()
      : above(victim, 2).setX(victim.pos.x - force.x * 0.9)
    victim.push = (victim.push || V3()).addScaledVector(force, 0.1 + weight * 0.2)
    if (blow.last) ring(point, '#9fe0ff', 2 + weight)
    star(point, '#9fe0ff', 1.4 + weight * 1.6)
    spray(point, force.clone().negate(), 7, ['#e8f7ff', '#7fd4ff'], 12)
    if (blow.last) orb(above(victim, 1.8), '#7fd4ff', 2.3)
    freeze(0.03 + weight * 0.05)
    feel.shakeBy(0.12 + weight * 0.2)
    if (!calm) feel.kickSpeed.addScaledVector(force, 5 + weight * 8)
    sound.play('block', { h: weight }, pan(point))
  }

  /** Caught by a counter: the attack stops, the answer is a contact of its own. */
  function playCaught({ blow, striker, victim }) {
    const close = isMelee(striker.event.move)
    const way = striker.pos.clone().sub(victim.pos).setY(0).normalize()
    const between = close ? striker.pos.clone().lerp(victim.pos, 0.5) : victim.pos.clone().addScaledVector(way, 0.9)
    between.y += 2
    snapToPose(victim, 'parry1', -30, null, 'p')
    if (blow.i) return void sound.play('parry', null, pan(between)) // the rest of a volley
    star(between, '#bfefff', 4, 0.2)
    ring(between, '#fff', 4)
    feel.flash = Math.max(feel.flash, 0.3)
    freeze(0.14)
    if (!calm) feel.punch = Math.max(feel.punch, 0.7)
    sound.play('parry', null, pan(between))
    pops.pop(blow.to, 'COUNTER!', above(victim, 4.3), 'word', '#bfefff', 38)
    if (striker.event.move === 'fondue') return // holds the beam until it comes back
    striker.hit = { ...blow, part: 'head', side: -1, n: 6 }
    striker.hitFrom = striker.pos.clone().sub(striker.drift)
  }

  /** The end of a trade: the own blow is done, now the one before it shows. */
  function playDrop({ blow, victim }) {
    const [pain, turn, extra] = painPose(blow)
    victim.floorClock = null
    victim.floor = 'down'
    strikeDown(victim, blow, pain, turn, extra, 'd')
    victim.fall = blow
  }

  /** Thrown to the ground, or pushed into the wall. */
  function crash(victim, point, { size, flat, shake }) {
    burst(point, 40, [GOLD, '#fff'], 12)
    debris(point, 26, 9)
    ring(point, '#fff', size, { flat })
    star(point, '#fff', 3, 0.13)
    feel.shakeBy(shake)
    freeze(0.08)
    victim.struck = 0.06
  }

  function playWall({ blow, victim }) {
    const { x } = victim.event
    const point = V3(tileX(x) + Math.sign(x - 6) * 0.9, 1.6, victim.pos.z)
    crash(victim, point, { size: 4.5, flat: false, shake: 0.58 })
    pops.pop(blow.to, 'WALL SPLAT', above(victim, 4.8), 'word', '#ff4d6d', 38)
    sound.play('wall', null, pan(point))
  }

  function playSlam({ blow, victim, weight }) {
    const point = V3(victim.pos.x, 0.15, victim.pos.z)
    const h = clamp(0.45 + weight * 0.5)
    crash(victim, point, { size: 6, flat: true, shake: 0.3 + h * 0.4 })
    if (!calm) feel.kickSpeed.y -= 14
    crater(point.x, 1.7, point.z)
    pops.pop(blow.to, 'SLAM!', above(victim, 4.8), 'word', '#ff4d6d', 38)
    sound.play('impact', { move: 'grab', h, side: 'slam' }, pan(point))
  }

  /** Cheese from the stands. */
  function playBoo({ blow, victim }) {
    const point = partOf(victim, blow)
    const rival = otherSide(blow.to)
    burst(point, 12, [GOLD, '#ff9f1c', '#e8a90c'], 6)
    star(point, GOLD, 1.2, 0.08)
    if (victim.floorClock == null && !victim.fall) {
      if (victim.event.hp <= 0 && blow.ends) {
        victim.fall = blow
        strikeDown(victim, blow, 'gut', 0, null, 'b')
      } else victim.flinch = flinch(blow, 0.7)
    }
    feel.shakeBy(0.12)
    feel.fans[rival] = Math.max(feel.fans[rival], 0.7)
    sound.play('splat', { h: blow.last ? 1 : 0.4 }, pan(point))
    if (!blow.i) sound.play('boo')
    if (!blow.last) return
    victim.cheesed = true
    spray(point, V3(0, 1, 0), 18, [GOLD, '#ffe98a', '#e8a90c'], 9)
  }

  const KINDS = {
    hit: playHit,
    block: playBlock,
    caught: playCaught,
    drop: playDrop,
    wall: playWall,
    slam: playSlam,
    boo: playBoo,
  }

  return { playContact }
}
