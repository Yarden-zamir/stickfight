import { sec } from '../fight/score.js'
import { $ } from '../lib/dom.js'
import { DEG, V3, clamp, easeInOut, hot, lerp } from '../lib/math.js'
import { PACE, SIDES, calm, isMelee } from '../lib/ring.js'
import * as THREE from '../vendor/three.js'
import { buildFighter } from './build.js'
import { FWD, LONG, THICK, UNIT, UP, bendLimb, chestAt, evenCurve, jointAt, limbCurve, skeleton } from './skeleton.js'
import { keepSolid, makeRoom } from './solid.js'

const WHITE = new THREE.Color(0.8, 0.76, 0.7)
const STEP = 0.46 // a foot stays where it is until the hip is this far away

// The fighters are drawn, not simulated. Every limb is one brush stroke with weight, and the body moves the way key frames do:
// hold a pose, cross to the next one fast, hold again. There are no springs, so nothing wobbles. Contacts are worked out from the poses.
export function createBodies({ fighters, stage, feel, show }) {
  // Scratch values, so that a frame allocates little
  const v1 = V3()
  const v2 = V3()
  const v3 = V3()
  const tint = new THREE.Color()
  const basis = new THREE.Matrix4()
  const turn = new THREE.Quaternion()

  for (const side of SIDES) buildFighter(fighters[side], side, stage.scene)

  function paint(side, color) {
    const fighter = fighters[side]
    if (fighter.color === color) return
    const { skin, suit } = fighter
    fighter.color = color
    skin.color.set(color).lerp(new THREE.Color('#ffffff'), 0.25)
    skin.emissive.set(color).multiplyScalar(0.22)
    suit.color.set(color).multiplyScalar(0.62)
    suit.emissive.set(color).multiplyScalar(0.1)
    fighter.skinGlow = skin.emissive.clone()
    fighter.suitGlow = suit.emissive.clone()
    fighter.tail.forEach(ribbon => ribbon.material.color.set(color))
    fighter.zoneUniforms.c.value.set(color)
    fighter.landMark.material.color.set(color)
    $('arena').style.setProperty('--' + side, color)
    for (const id of ['d', 'c']) $(id + side).style.setProperty('--c', color)
  }

  /** Two fighters may pick nearly the same colour. Then b gets the opposite hue, in the arena only. */
  function distinctColor(a, b) {
    const color = new THREE.Color(b)
    const taken = new THREE.Color(a).getHSL({})
    const { h, s, l } = color.getHSL({})
    const apart = Math.abs(taken.h - h)
    if (Math.min(apart, 1 - apart) >= 0.14) return b
    return '#' + color.setHSL((taken.h + 0.5) % 1, Math.max(0.75, s), clamp(l, 0.5, 0.65)).getHexString()
  }

  /** Both bodies, step by step: place them, make room, bend the limbs, keep everything solid, then draw. */
  function drawBodies(dt) {
    const { a, b } = fighters
    placeBody(a, dt)
    placeBody(b, dt)
    if (a.group.visible && b.group.visible) makeRoom(a, b)
    reachLimbs(a, dt)
    reachLimbs(b, dt)
    keepSolid(a, b, dt)
    keepSolid(b, a, dt)
    drawBody(a, b, dt)
    drawBody(b, a, dt)
  }

  function placeBody(fighter, dt) {
    const { group, yaw } = fighter
    flashWhite(fighter, dt)
    // A face plant folds forward, so the feet give way.
    const plants = fighter.floor === 'plant' && fighter.floorClock != null && fighter.floorClock < 0.5
    fighter.giveWay = lerp(fighter.giveWay || 0, plants ? 0.95 : 0, clamp(dt * 9))
    group.position.copy(fighter.pos)
    group.position.x -= Math.cos(yaw) * fighter.giveWay
    group.position.z += Math.sin(yaw) * fighter.giveWay
    group.rotation.y = yaw
    fighter.body.rotation.set(0, fighter.spin, fighter.flip)
    group.updateMatrixWorld(true)
    fighter.joints = skeleton(fighter.angles)
  }

  /** A body that was just hit lights up, also while the picture stands still. */
  function flashWhite(fighter, dt) {
    if (fighter.struck > 0) fighter.struck -= feel.freeze > 0 ? (1 / 60) * PACE * show.speed : dt
    const white = calm ? 0 : clamp((fighter.struck || 0) * 22)
    fighter.skin.emissive.copy(fighter.skinGlow).lerp(WHITE, white)
    fighter.suit.emissive.copy(fighter.suitGlow).lerp(WHITE, white)
    fighter.white.emissive.copy(WHITE).multiplyScalar(white)
  }

  function reachLimbs(fighter, dt) {
    const { joints, rig, aim, landing, reach } = fighter
    const [thigh, shin] = LONG.leg
    const [arm, fore] = LONG.arm
    fighter.feet.forEach((foot, i) => {
      placeFoot(fighter, foot, i, dt)
      const n = i + 1
      const target = rig.worldToLocal(foot.p.clone())
      bendLimb(joints['hp' + n], joints['k' + n], joints['f' + n], target, thigh, shin, FWD, foot.w)
    })
    if (reach <= 0.01 || !aim || !landing) return
    const target = rig.worldToLocal(aim.clone())
    const [kind, n] = landing.limb
    if (kind === 'f') return bendLimb(joints.hp1, joints.k1, joints.f1, target, thigh, shin, UP, reach)
    const elbow = V3(-0.4, -1, 0)
    bendLimb(joints['sh' + n], joints['e' + n], joints['h' + n], target, arm, fore, elbow, reach)
    if (landing.move === 'grab')
      bendLimb(joints.sh2, joints.e2, joints.h2, target.add(v3.set(0, 0, -0.3)), arm, fore, elbow, reach)
  }

  /** A planted foot holds its place and takes a step when the body has gone too far. One foot at a time. */
  function placeFoot(fighter, foot, i, dt) {
    const home = fighter.rig.localToWorld(fighter.joints['f' + (i + 1)].clone()).setY(0.15)
    const planted = fighter.planted && fighter.pos.y < 0.08 && !fighter.spin && !fighter.flip
    if (!planted || foot.w < 0.02) {
      foot.p.copy(home)
      foot.k = 1
    }
    foot.w = lerp(foot.w, planted ? 1 : 0, clamp(dt * 24))
    if (foot.k < 1) {
      foot.k = Math.min(1, foot.k + dt / 0.1)
      foot.to.lerp(home, clamp(dt * 20))
      foot.p.lerpVectors(foot.from, foot.to, easeInOut(foot.k))
      foot.p.y = 0.15 + Math.sin(foot.k * Math.PI) * 0.2
    } else if (foot.p.distanceTo(home) > STEP && fighter.feet[1 - i].k >= 0.6) {
      foot.k = 0
      foot.from.copy(foot.p)
      foot.to.copy(home)
    }
  }

  function drawBody(fighter, rival, dt) {
    const { strokes, joints } = fighter
    strokes.torso.set(limbCurve(joints.hip, joints.mid, joints.neck, 1))
    strokes.yoke.set(limbCurve(joints.sh1, v3.copy(joints.neck).lerp(joints.mid, 0.16), joints.sh2, 0.8))
    strokes.arm1.set(limbCurve(joints.sh1, joints.e1, joints.h1, 0.62))
    strokes.arm2.set(limbCurve(joints.sh2, joints.e2, joints.h2, 0.62))
    strokes.leg1.set(limbCurve(joints.hp1, joints.k1, joints.f1, 0.55))
    strokes.leg2.set(limbCurve(joints.hp2, joints.k2, joints.f2, 0.55))
    for (const end of fighter.ends) drawEnd(fighter, end)
    drawHead(fighter, rival, dt)
    fighter.belt.position.copy(joints.hip).lerp(joints.mid, 0.44)
    fighter.belt.quaternion.setFromUnitVectors(UP, v1.copy(joints.mid).sub(joints.hip).normalize())
    drawHair(fighter, dt)
    drawFace(fighter)
    fighter.group.updateMatrixWorld(true)
    drawSmear(fighter, dt)
  }

  /** Gloves sit on the hands. Shoes also turn: flat on the ground, or in line with the shin. */
  function drawEnd({ joints, feet }, { joint, mesh }) {
    const [kind, n] = joint
    mesh.position.copy(joints[joint])
    if (kind !== 'f') return
    const up = v1
      .copy(joints['k' + n])
      .sub(joints[joint])
      .normalize()
      .lerp(UP, feet[n - 1].w)
      .normalize()
    const toe = v2.copy(FWD).addScaledVector(up, -up.x)
    if (toe.lengthSq() < 0.02) toe.set(0, 1, 0).addScaledVector(up, -up.y)
    toe.normalize()
    mesh.quaternion.setFromRotationMatrix(basis.makeBasis(toe, up, v3.crossVectors(toe, up)))
    mesh.position.addScaledVector(toe, 0.1)
  }

  /** The head keeps its eyes on the rival while the fighter is in control, and goes with the neck when not. */
  function drawHead(fighter, rival, dt) {
    const { head, joints, pos, hit, floor, floorClock } = fighter
    const down = floorClock != null
    const dazed = show.phase === 'beat' && hit && show.t - hit.t < sec(0.2)
    fighter.loose = lerp(fighter.loose, dazed ? 0.75 : down || fighter.hp <= 0 ? 1 : 0, clamp(dt * 20))
    const away = Math.max(1.5, Math.hypot(rival.pos.x - pos.x, rival.pos.z - pos.z))
    const look = Math.atan2(rival.pos.y - pos.y, away) * 0.55
    const neck = v1.copy(joints.head).sub(joints.neck)
    const roll = Math.atan2(-neck.x, neck.y)
    const twist = (fighter.angles[10] || 0) * DEG * -0.2 * (1 - fighter.loose)
    head.position.copy(joints.head)
    head.rotation.set(0, twist, lerp(roll * 0.3 + look, roll, fighter.loose))
    // On the floor the face rolls toward the camera.
    fighter.headRoll = lerp(fighter.headRoll || 0, down && floorClock < 0.5 ? 1 : 0, clamp(dt * 9))
    if (fighter.headRoll > 0.01 && floor !== 'plant') {
      const toward = Math.cos(fighter.yaw) >= 0 ? -1 : 1
      head.quaternion.premultiply(turn.setFromAxisAngle(neck.normalize(), fighter.headRoll * 0.85 * toward))
    }
    fighter.tail.forEach(ribbon => (ribbon.rotation.z = fighter.headRoll * (floor === 'plant' ? 1.45 : -1.3)))
    fighter.hatSize = lerp(fighter.hatSize, fighter.cheesed ? 1 : 0, clamp(dt * 16))
    fighter.hat.visible = fighter.hatSize > 0.05
    fighter.hat.scale.setScalar(fighter.hatSize)
    fighter.hat.scale.y *= 1 + Math.sin(show.clock * 3) * 0.015
  }

  /** Hair and headband drag behind the movement of the head. The golden form pulls the hair up. */
  function drawHair(fighter, dt) {
    const { golden, yaw } = fighter
    const { clock } = show
    const at = fighter.rig.localToWorld(v3.copy(fighter.joints.head))
    fighter.headAt = fighter.headAt || at.clone()
    let drag = fighter.hairDrag || 0
    if (dt > 1e-5 && feel.freeze <= 0) {
      const forward = Math.cos(yaw) >= 0 ? 1 : -1
      drag = clamp((((at.x - fighter.headAt.x) * forward) / dt) * 0.06, -0.7, 0.7)
    }
    fighter.hairDrag = lerp(fighter.hairDrag || 0, drag, clamp(dt * 12))
    fighter.headAt.copy(at)
    fighter.spikes.forEach((spike, i) => {
      const flicker = Math.sin(clock * (3 + golden * 14) + i) * (0.02 + golden * 0.05)
      spike.rotation.z = -spike.userData.lean * (1 - golden * 0.55) + fighter.hairDrag * 0.7 + flicker
      spike.scale.set(1 + golden * 0.15, 1 + golden * 0.45, 1 + golden * 0.15)
    })
    const lift = 1 - Math.min(0.9, Math.abs(fighter.hairDrag) * 1.4)
    fighter.tail.forEach((ribbon, i) => {
      const points = ribbon.geometry.attributes.position
      for (let k = 0; k < points.count; k++) {
        const q = -points.getX(k)
        const wave = Math.sin(clock * 5 - q * 4 + i * 2) * 0.08 * q
        points.setZ(k, Math.sin(clock * 7 - q * 5 + i) * 0.11 * q)
        points.setY(k, (k < 9 ? 0.065 : -0.065) - q * (0.3 + i * 0.3) * lift + wave)
      }
      points.needsUpdate = true
    })
    fighter.hairColor.color.set('#1b1426').lerp(tint.set('#ffd21a'), golden)
    fighter.hairColor.emissive.set('#ffb000').multiplyScalar(golden * 0.9)
  }

  function drawFace({ hp, floorClock, crosses, eyes, golden }) {
    const out = hp <= 0 && floorClock != null
    crosses.forEach(cross => (cross.visible = out))
    eyes.forEach(eye => {
      eye.visible = !out
      eye.material.color.set('#0c0714').lerp(hot('#3affd0', 1.6), golden)
    })
  }

  /** The stroke a fast fist or foot leaves behind: it grows during the strike, stands through the freeze and is gone right after. */
  function drawSmear(fighter, dt) {
    const { trail, smear, smearColor } = fighter
    const { t } = show
    const event = show.phase === 'beat' && fighter.event
    const runs = event && (event.move === 'dash' || event.move === 'dodge')
    if (!event || calm || (!isMelee(event) && !runs)) {
      trail.length = 0
      return smear.show(false)
    }
    const swing =
      !runs &&
      fighter.blows.find(blow => blow.limb && t > blow.t - sec(blow.of > 1 ? 0.06 : 0.11) && t < blow.t + 0.012)
    const grows = runs ? t > 0.06 && t < 0.26 : !!swing
    if (swing && fighter.smearOf !== swing.i) {
      fighter.smearOf = swing.i
      trail.length = 0
    }
    if (grows) {
      const at = jointAt(fighter, runs ? 'mid' : swing.limb)
      if (!trail.length || trail.at(-1).at.distanceTo(at) > 0.05) trail.push({ at, life: 0.11 })
    }
    if (feel.freeze <= 0) trail.forEach(point => (point.life -= dt * (grows ? 0.3 : 1.6)))
    while (trail.length && trail[0].life <= 0) trail.shift()
    const long = trail.length > 2 && trail[0].at.distanceTo(trail.at(-1).at) > 0.3
    smear.show(long && fighter.group.visible)
    if (!long) return
    smearColor.color.copy(hot(fighter.color || '#fff', 1.15)).lerp(tint.set('#fff'), 0.25)
    smearColor.opacity = 0.8 * clamp(trail.at(-1).life / 0.06)
    smear.set(evenCurve(trail.map(point => point.at)), (runs ? 1.7 : 0.6) + 0.4 * clamp(trail.length / 6))
  }

  /** Root and length of the limb that delivers a blow. */
  function limbOf(fighter, { limb }) {
    if (limb[0] === 'f') return { root: jointAt(fighter, 'hp1'), length: 81 * UNIT }
    return { root: jointAt(fighter, limb === 'h2' ? 'sh2' : 'sh1'), length: 64 * UNIT }
  }

  /** The point a blow is meant for: on the near side of the body, or the chin from below. */
  function targetOf(fighter, rival, { move, part }) {
    const near = V3().copy(fighter.pos).sub(rival.pos).setY(0).normalize()
    if (move === 'uppercut')
      return jointAt(rival, 'head')
        .addScaledVector(near, 0.3)
        .add(v3.set(0, -0.34, 0))
    return surface(rival, near, part, THICK[part])
  }

  const surface = (rival, near, part, thick) =>
    (part === 'chest' ? chestAt(rival) : jointAt(rival, part)).addScaledVector(near, thick + 0.12)

  /** Where a blow lands: on the part it is meant for, or on the nearest part of the rival if that is out of reach. */
  function contactPoint(fighter, rival, blow) {
    const { root, length } = limbOf(fighter, blow)
    const target = targetOf(fighter, rival, blow)
    if (blow.move === 'uppercut' || target.distanceTo(root) <= length + 0.24) return target
    const near = V3().copy(fighter.pos).sub(rival.pos).setY(0).normalize()
    return Object.entries({ head: 0.43, chest: 0.27, hip: 0.24, k1: 0.18, k2: 0.18, f1: 0.2 })
      .map(([part, thick]) => surface(rival, near, part, thick))
      .concat(target)
      .sort((a, b) => a.distanceTo(root) - b.distanceTo(root))[0]
  }

  /** How far the limb is from reaching its true target. */
  function missingReach(fighter, rival, blow) {
    const { root, length } = limbOf(fighter, blow)
    return targetOf(fighter, rival, blow).distanceTo(root) - length
  }

  return { paint, distinctColor, contactPoint, missingReach, drawBodies }
}
