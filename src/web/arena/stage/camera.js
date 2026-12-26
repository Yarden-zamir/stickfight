import { dice } from '../fight/score.js'
import { jointAt } from '../fighters/skeleton.js'
import { V3, clamp, glide, lerp } from '../lib/math.js'
import * as THREE from 'three'
import { planBeat } from './director.js'
import { createShots } from './shots.js'

/** How the three intros look at a fighter: where the camera starts, where it goes, how wide and how tilted it is. */
const INTROS = [
  { from: [5.2, 1.2, 4.6], to: [4, 1.9, 5.2], fov: 38, roll: 0 },
  { from: [2.6, 0.5, 5.4], to: [3.4, 0.7, 4.6], fov: 48, roll: 0.07 },
  { from: [3.6, 3.4, 4.8], to: [2.6, 2.6, 5.4], fov: 34, roll: -0.05 },
]

/** Shots that are about one fighter. All others show both. */
const ONE_ONLY = new Set(['shoulder', 'face', 'pelted', 'ground'])

/**
 * The camera. It always moves toward a goal, and jumps there when a shot cuts.
 * It never crosses the line between the fighters, and a blow always lands inside the picture.
 */
export function createCamera({ show, fighters, stage, feel }) {
  const { camera, cameraLook } = stage
  const { a, b } = fighters
  const goal = { place: V3(), look: V3(), fov: 38, roll: 0 }
  const place = V3(0, 4, 16)
  let fov = 38
  let roll = 0
  let plan = { list: [], side: 1, name: 'wide' }
  let current = null // the shot that is on
  let duel = null // the shot while the sparks run
  let seesBoth = false // this view is about both fighters

  // Scratch values, so that a frame allocates little
  const screenPoint = V3()
  const target = V3()
  const testCamera = new THREE.PerspectiveCamera()

  /** How dramatic this moment is, from 0 to 1. */
  function drama() {
    if (!show.round || show.phase === 'end') return 0
    const low = Math.min(a.hp, b.hp)
    const danger = low < 30 ? 0.25 : low < 60 ? 0.12 : 0
    return clamp((show.roundIndex / 5) * 0.5 + danger + (show.heat() > 1 ? 0.3 : 0) + (show.lastBlow ? 0.3 : 0))
  }

  /** The line between the fighters: d along it, n toward the camera's side, the middle, and how high the higher one is. */
  function fightLine() {
    const d = V3().copy(b.pos).sub(a.pos).setY(0)
    if (d.lengthSq() < 0.01) d.set(1, 0, 0)
    d.normalize()
    const n = V3(-d.z, 0, d.x)
    if (n.z < 0) n.negate()
    return { d, n, mid: a.pos.clone().add(b.pos).multiplyScalar(0.5), up: Math.max(a.pos.y, b.pos.y) }
  }

  /** A direction from the fight to the camera, turned by an angle away from straight on. */
  const swing = (n, d, angle) => n.clone().multiplyScalar(Math.cos(angle)).addScaledVector(d, Math.sin(angle))

  /** The points of a body that have to be in the picture. */
  function outline(fighter) {
    const { pos } = fighter
    if (!fighter.fall && fighter.floorClock == null) return [V3(pos.x, pos.y + 0.1, pos.z), V3(pos.x, pos.y + 3, pos.z)]
    return fighter.joints.head ? ['head', 'hip', 'f1'].map(joint => jointAt(fighter, joint)) : [pos.clone()]
  }

  /** Moves the goal straight back until every given body is inside the picture. */
  function frameUp(bodies, wide = 0.84, tall = 0.74) {
    const points = bodies.flatMap(outline)
    testCamera.fov = goal.fov
    testCamera.aspect = camera.aspect
    testCamera.updateProjectionMatrix()
    for (let i = 0; i < 6; i++) {
      testCamera.position.copy(goal.place)
      testCamera.lookAt(goal.look)
      testCamera.updateMatrixWorld()
      const over = Math.max(0, ...points.map(point => outside(point, wide, tall)))
      if (over <= 1.01) return
      goal.place
        .sub(goal.look)
        .multiplyScalar(Math.min(1.5, over * 1.01))
        .add(goal.look)
    }
  }

  /** 1 is at the edge of the allowed part of the picture. The lower corners hold the cards. */
  function outside(point, wide, tall) {
    const { x, y, z } = screenPoint.copy(point).project(testCamera)
    if (z > 1) return 1.5
    return Math.max(Math.abs(x) / (y < -0.2 ? wide * 0.66 : wide), y > 0 ? y / tall : -y / 0.74)
  }

  /** Whether somebody would leave the picture if the camera stood where it is going to stand now. */
  function losesSight() {
    testCamera.fov = fov
    testCamera.aspect = camera.aspect
    testCamera.updateProjectionMatrix()
    testCamera.position.copy(place)
    testCamera.lookAt(cameraLook)
    testCamera.updateMatrixWorld()
    return [a, b].flatMap(outline).some(point => {
      const { x, y, z } = screenPoint.copy(point).project(testCamera)
      return z > 1 || Math.abs(x) > 0.94 || Math.abs(y) > 0.94
    })
  }

  /** Whoever flies faster than the camera pulls it along, so nobody is gone for more than a blink. */
  function catchUp() {
    for (let i = 0; i < 8 && losesSight(); i++) approach(0.25, 0.25)
  }

  function approach(k, kLook) {
    place.lerp(goal.place, k)
    cameraLook.lerp(goal.look, kLook)
    fov = lerp(fov, goal.fov, k)
    roll = lerp(roll, goal.roll, k)
  }

  const SHOTS = createShots({ show, a, b, camera, goal, frameUp, fightLine, swing, drama })

  function planShots() {
    plan = planBeat({ show, fighters, drama: drama(), last: plan })
    current = null
  }

  /** The scene was wiped: no shot is left to finish. */
  function forgetShots() {
    plan = { ...plan, list: [] }
    current = null
    duel = null
  }

  function moveCamera(dt) {
    const { phase } = show
    goal.fov = 38
    goal.roll = 0
    let speed = null
    seesBoth = false
    if (phase === 'route') speed = follow(duelShot())
    else if (phase === 'beat' && plan.list.length) speed = follow(beatShot())
    else if (phase === 'intro' && show.t < 2.7) speed = introduce(show.t < 1.35 ? a : b)
    else if (phase === 'outro' && show.round.winner) speed = praise(fighters[show.round.winner], show.round.ko)
    ease(dt, speed ?? circle())
  }

  /** Stands at once where it would go: after a jump in time, or when the picture got another shape. */
  function settle() {
    moveCamera(0)
    approach(1, 1)
    ease(0, 0)
  }

  function duelShot() {
    if (duel?.beat !== show.beatIndex) {
      const number = dice(show.match.match, show.roundIndex, show.beatIndex, 'duel')
      duel = { beat: show.beatIndex, name: 'duel', side: -plan.side, r: number(), born: show.clock }
    }
    return duel
  }

  function beatShot() {
    const { list } = plan
    return list.findLast(shot => show.t >= shot.t) ?? list[0]
  }

  function follow(shot) {
    const fresh = shot !== current && shot !== duel
    if (fresh) {
      current = shot
      shot.born = show.clock
    }
    const { hero } = shot
    const speed = SHOTS[shot.name]({ ...shot, rival: hero === a ? b : a, age: show.clock - shot.born })
    goal.place.y = Math.max(0.4, goal.place.y)
    if (fresh && shot.cut) {
      approach(1, 1)
    }
    seesBoth = !ONE_ONLY.has(shot.name)
    return speed
  }

  function introduce(fighter) {
    const { pos, face, side } = fighter
    const intro = INTROS[show.roundIndex % INTROS.length]
    show.cue('look at ' + side, 0, () => {
      place.set(pos.x + face * intro.from[0], intro.from[1], intro.from[2])
      cameraLook.set(pos.x, 2.4, 0)
    })
    goal.fov = intro.fov
    goal.roll = face * intro.roll
    goal.place.set(pos.x + face * intro.to[0], intro.to[1], intro.to[2] * Math.max(1, 1.1 / camera.aspect))
    goal.look.set(pos.x + face * 0.4, 1.7, 0)
    return 1.2
  }

  /** The winner of a round, from one side to the other. After a knockout the loser stays in the picture. */
  function praise({ pos, face }, ko) {
    const { middle, height, distance } = overview()
    const angle = face * glide(0.5, -0.25, show.t / 3)
    const far = Math.max(8.6, distance * (ko ? 1.04 : 0.84))
    const above = camera.aspect > 1 ? height - 0.85 : height // the result is written below their feet
    goal.look.set(lerp(middle.x, pos.x, ko ? 0.2 : 0.55), above, middle.z)
    goal.fov = 40
    goal.roll = face * (ko ? 0.04 : 0)
    goal.place.set(goal.look.x + Math.sin(angle) * far, ko ? 0.8 : 1.5, goal.look.z + Math.cos(angle) * far)
    if (ko) frameUp([a, b], 0.8, 0.72)
    seesBoth = ko
    return 2.2
  }

  /** A view that holds both fighters, whatever the shape of the screen. */
  function overview() {
    const up = Math.max(a.pos.y, b.pos.y)
    const gap = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)
    const half = Math.tan((38 * Math.PI) / 360) * camera.aspect
    return {
      half,
      middle: V3((a.pos.x + b.pos.x) / 2, 0, (a.pos.z + b.pos.z) / 2),
      height: 2.05 + up * 0.42,
      distance: Math.max(9.4 + up * 1.7, (gap + (camera.aspect < 1 ? 4.8 : 7)) / (2 * half)),
    }
  }

  /** Nothing to follow: the camera drifts from side to side. */
  function circle() {
    const { phase, clock } = show
    const { half, middle, height, distance } = overview()
    const drift = (angle, far, high) =>
      goal.place.set(goal.look.x + Math.sin(angle) * far, high, goal.look.z + Math.cos(angle) * far)
    if (phase === 'end') {
      const low = camera.aspect > 1.9 // on a phone held sideways the result takes a third of the height
      goal.look.set(show.match.winner ? 0.8 : 0, low ? 2.5 : 3.5, 0)
      drift(Math.sin(clock * 0.2) * 0.3, Math.max(low ? 20 : 17.5, 6.2 / half), 2.4)
      return 1.6
    }
    if (phase === 'wait' || phase === 'missing') {
      goal.look.set(0, 2.6, 0)
      drift(Math.sin(clock * 0.12) * 0.6, 17, 4.5)
      return 1
    }
    if (phase === 'intro') show.cue('look at both', 0, () => place.set(middle.x + 7, 7, distance * 0.9))
    goal.look.set(middle.x, height, middle.z)
    drift(Math.sin(clock * 0.23) * 0.22, distance, 3)
    return phase === 'intro' ? 5 : 3.2
  }

  function ease(dt, speed) {
    const k = clamp(1 - Math.exp(-speed * dt))
    const { kick, kickSpeed } = feel
    approach(k, clamp(1 - Math.exp(-speed * 1.5 * dt)))
    if (seesBoth && dt) catchUp()
    kickSpeed.addScaledVector(kick, -260 * dt).multiplyScalar(Math.exp(-13 * dt))
    kick.addScaledVector(kickSpeed, dt).clampLength(0, 1.6)
    // Shake is smooth noise that fades, never random jumps: the picture trembles but stays readable.
    const T = show.clock * 2
    const shake = Math.min(1, feel.shake) ** 1.4
    const nx = (Math.sin(T * 41) + Math.sin(T * 27.3 + 1.7)) / 2
    const ny = (Math.sin(T * 36.7 + 0.6) + Math.sin(T * 23.1 + 4)) / 2
    const jolt = clamp(camera.aspect, 0.4, 1) // the same push moves a narrow picture much further
    camera.position.copy(place).addScaledVector(kick, jolt)
    camera.position.x += nx * shake * 0.34
    camera.position.y = Math.max(0.32, camera.position.y + ny * shake * 0.28)
    camera.fov = fov - feel.punch * 4.5
    camera.updateProjectionMatrix()
    camera.lookAt(target.copy(cameraLook).addScaledVector(kick, 1.25 * jolt))
    camera.rotateZ(roll + nx * shake * 0.02)
    camera.updateMatrixWorld()
    stage.clearView([a, b].filter(fighter => fighter.floorClock != null).flatMap(outline), dt || 1)
  }

  return { forgetShots, planShots, drama, moveCamera, settle, fightLine, swing, shot: () => current }
}
