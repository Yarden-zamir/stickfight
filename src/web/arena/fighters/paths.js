import { blowPose, painPose } from './poses.js'
import { poseAngles } from '../../figure/poses.js'
import { THICK, UNIT, skeleton, trunkBeads } from './skeleton.js'
import { V3, clamp } from '../lib/math.js'
import { FLIGHT, LANE, SIDES, isMelee, otherSide, tileX } from '../lib/ring.js'

/** Two guards need this much room between the middles of the fighters. One tile is less. */
const GUARD_ROOM = 2.5
/** How far short of the rival a blow without contact stays. */
const SHORT = 0.9
const SHORT_WHEN_STUFFED = 0.3
/** The least distance between the fighters for a move. For the others it depends on what they hit. */
const LEAST_GAP = { uppercut: 0.8, grab: 1.1, scrap: 1.15, jump_kick: 1 }
const ARM = 64
const LEG = 81

const jointsOf = (pose, turn, extra) => skeleton(poseAngles(pose, turn).map((angle, i) => angle + (extra?.[i] || 0)))

/** The pose the rival is in when a blow lands, as [name, turn, extra angles]. coiled: about to throw a blow of its own. */
function poseWhenHit(blow, coiled) {
  if (blow.kind === 'block') return ['brace', 6 + blow.side * 14]
  if (blow.kind === 'caught') return ['parry1', -30]
  if (coiled) return [coiled + '0', 0]
  if (blow.move === 'sweep') return ['idle', 0]
  return painPose(blow)
}

/** How far a limb gets at the height of its target. An arm that reaches up or down covers less ground. */
function reach(blow, joints, height) {
  const leg = blow.limb[0] === 'f'
  const root = joints[leg ? 'hp1' : 'sh' + blow.limb[1]]
  const length = (leg ? LEG : ARM) * UNIT * 0.97
  return root.x + Math.sqrt(Math.max(0.12, length * length - (height - root.y) ** 2))
}

/** Whatever the arm could reach, two heads and chests need their own room. */
function roomForBodies(joints, rivalJoints) {
  let room = 0
  const rivalBeads = trunkBeads(rivalJoints)
  for (const p of trunkBeads(joints))
    for (const q of rivalBeads) {
      const touch = p.r + q.r + 0.05
      const h = touch * touch - (p.y - q.y) ** 2 - (p.z + q.z) ** 2
      if (h > 0) room = Math.max(room, p.x + q.x + Math.sqrt(h))
    }
  return room
}

/**
 * How far apart the fighters stand when a blow lands exactly on its target. Both poses are known, so the distance follows from them.
 * height: how much higher the target is than the limb.
 */
function contactGap(blow, coiled) {
  const joints = jointsOf(...blowPose(blow))
  const rivalJoints = jointsOf(...poseWhenHit(blow, coiled))
  const limb = joints[blow.limb]
  const target = blow.part === 'chest' ? rivalJoints.neck.clone().lerp(rivalJoints.hip, 0.35) : rivalJoints[blow.part]
  const straight = blow.move === 'grab' || blow.move === 'jump_kick'
  const far = straight ? limb.x : reach(blow, joints, target.y)
  const least = LEAST_GAP[blow.move] || (blow.part === 'head' ? 1.22 : 1.35)
  return {
    gap: Math.max(roomForBodies(joints, rivalJoints), least, far + target.x + THICK[blow.part] + 0.06),
    height: target.y - limb.y,
  }
}

/** One tile apart is closer than two guards are long: pushes both apart. face: the way a looks, if they stand on one spot. */
function giveRoom(a, b, face) {
  const way = b.clone().sub(a).setY(0)
  const distance = way.length()
  if (distance >= GUARD_ROOM || Math.abs(a.y - b.y) >= 1) return
  if (distance < 0.01) way.set(face, 0, 0)
  way.normalize().multiplyScalar((GUARD_ROOM - distance) / 2)
  a.sub(way)
  b.add(way)
}

export function createPaths({ show, fighters }) {
  /** Works out where each fighter goes this beat: start, stand, contact point, end. Paths are continuous from beat to beat. */
  function planPaths() {
    for (const side of SIDES) {
      const fighter = fighters[side]
      const { event } = fighter
      fighter.from = fighter.pos.clone()
      const aloft = event.move === 'fly' || (fighter.fly && !event.dive && event.move !== 'stunned')
      fighter.stand = V3(tileX(event.at ?? event.x), aloft ? FLIGHT : 0, (event.z || 0) * LANE)
      fighter.to = V3(tileX(event.x), event.air ? FLIGHT : 0, (event.z || 0) * LANE)
      fighter.fly = !!event.air
      fighter.drift = V3()
    }
    for (const place of ['stand', 'to']) giveRoom(fighters.a[place], fighters.b[place], fighters.a.face)
    for (const side of show.score.first === 'b' ? ['b', 'a'] : SIDES) planContact(side)
  }

  /** Every striker stands exactly where the limb of the first contact reaches. */
  function planContact(side) {
    const fighter = fighters[side]
    const rival = fighters[otherSide(side)]
    const { event, stand } = fighter
    fighter.contactAt = stand.clone()
    if (!isMelee(event.move)) return
    const { both, first } = show.score
    const second = both && side !== first
    const foe = second ? rival.contactAt : rival.stand
    const away = stand.clone().sub(foe).setY(0)
    if (away.lengthSq() < 0.01) away.set(-fighter.face, 0, 0)
    away.normalize()
    const landing = fighter.blows.find(blow => blow.kind !== 'miss')
    if (!landing) {
      fighter.contactAt.addScaledVector(away, event.result === 'stuffed' ? -SHORT_WHEN_STUFFED : -SHORT)
      return
    }
    const trades = both && !second && isMelee(rival.event.move) && rival.event.result === 'hit'
    const coiled = trades && rival.event.move
    for (const blow of fighter.blows) blow.gap = contactGap(blow, coiled).gap
    const { gap, height } = contactGap(landing, coiled)
    fighter.contactAt.copy(foe).addScaledVector(away, gap)
    fighter.contactAt.y = Math.max(stand.y, foe.y)
    if (foe.y > stand.y) fighter.contactAt.y -= 0.35
    if (event.move === 'jump_kick') fighter.contactAt.y += clamp(height, 0.1, 1.2)
  }

  return { planPaths }
}
