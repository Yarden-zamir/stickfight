import { UNIT, jointsOf } from '../../figure/joints.js'
import { V3, clamp } from '../lib/math.js'

export { UNIT }

// Scratch values, so that a frame allocates little
const v1 = V3()
const v2 = V3()

export const UP = V3(0, 1, 0)

export const FWD = V3(1, 0, 0)
/** Points along a limb, less one. */
export const SEGMENTS = 14

// How thick each part is along its length. Drawing and collision read the same numbers.
export const WIDE = {
  torso: [
    [0, 0.175],
    [0.35, 0.148],
    [0.78, 0.222],
    [1, 0.14],
  ],
  arm: [
    [0, 0.1],
    [0.3, 0.104],
    [0.55, 0.088],
    [0.8, 0.1],
    [1, 0.07],
  ],
  leg: [
    [0, 0.165],
    [0.28, 0.15],
    [0.52, 0.108],
    [0.72, 0.125],
    [1, 0.08],
  ],
}

export const FIST = 0.175
export const FOOT = 0.165
export const SKULL = 0.37

/** Radius of a part at a point along it, from 0 to 1. */
export const girth = (width, along) => {
  let i = 1
  while (i < width.length - 1 && width[i][0] < along) i++
  const [a, x] = width[i - 1]
  const [b, y] = width[i]
  const k = clamp((along - a) / (b - a))
  return x + (y - x) * k * k * (3 - 2 * k)
}

const curve = Array.from({ length: SEGMENTS + 1 }, () => V3())

/** Points of a limb: straight at both ends, one soft curve through the joint. soft 1 is a single arc. */
export function limbCurve(a, b, c, soft) {
  const A = a.clone().lerp(b, 1 - soft)
  const C = c.clone().lerp(b, 1 - soft)
  for (let i = 0; i <= SEGMENTS; i++) {
    const u = i / SEGMENTS
    const e = (1 - soft) / 2 + 0.001
    if (u < e) curve[i].copy(a).lerp(A, u / e)
    else if (u > 1 - e) curve[i].copy(C).lerp(c, (u - 1 + e) / e)
    else {
      const v = (u - e) / (1 - 2 * e)
      curve[i]
        .copy(A)
        .multiplyScalar((1 - v) ** 2)
        .addScaledVector(b, 2 * v * (1 - v))
        .addScaledVector(C, v * v)
    }
  }
  return curve
}

/** The same number of points, evenly spread along any path. */
export function evenCurve(list) {
  const d = [0]
  for (let i = 1; i < list.length; i++) d.push(d[i - 1] + list[i].distanceTo(list[i - 1]))
  const L = d.at(-1) || 1
  for (let i = 0, k = 1; i <= SEGMENTS; i++) {
    const x = (L * i) / SEGMENTS
    while (k < list.length - 1 && d[k] < x) k++
    curve[i].copy(list[k - 1]).lerp(list[k], clamp((x - d[k - 1]) / (d[k] - d[k - 1] || 1)))
  }
  return curve
}

/** The joints of a pose as vectors. */
export function skeleton(angles) {
  const joints = jointsOf(angles)
  for (const name in joints) joints[name] = V3(joints[name].x, joints[name].y, joints[name].z)
  return joints
}

/** Two-bone IK: puts the end of a limb on a target and bends the middle joint toward the pole. w blends with the pose. */
export function bendLimb(root, mid, end, target, l1, l2, pole, w) {
  if (w <= 0.001) return
  v1.copy(target).sub(root)
  const len = v1.length()
  const d = clamp(len, Math.abs(l1 - l2) + 0.03, l1 + l2 - 0.015)
  if (len < 0.001) return
  v1.divideScalar(len)
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
  v2.copy(pole).addScaledVector(v1, -pole.dot(v1))
  if (v2.lengthSq() < 1e-6) v2.set(0, 0, 1)
  v2.normalize()
  const m = root.clone().addScaledVector(v1, a).addScaledVector(v2, h)
  const e = root.clone().addScaledVector(v1, d)
  mid.lerp(m, w)
  end.lerp(e, w)
}

export const jointAt = (fighter, joint) => fighter.rig.localToWorld(fighter.joints[joint].clone())
export const chestAt = fighter => jointAt(fighter, 'neck').lerp(jointAt(fighter, 'hip'), 0.35)

/** Every limb: its name, its three joints, how soft it bends, and its side of the body. */
export const LIMBS = [
  ['leg1', 'hp1', 'k1', 'f1', 0.55, 1],
  ['leg2', 'hp2', 'k2', 'f2', 0.55, -1],
  ['arm1', 'sh1', 'e1', 'h1', 0.62, 1],
  ['arm2', 'sh2', 'e2', 'h2', 0.62, -1],
]

/** Lengths of the two bones of a limb. */
export const LONG = { arm: [33 * UNIT, 31 * UNIT], leg: [41 * UNIT, 40 * UNIT] }
const TIP = { arm: FIST, leg: FOOT }

/** A limb as a row of balls, for finding out what touches what. u runs from the root to the tip. */
export const limbBeads = (j, [n, a, b, c, soft]) => {
  const k = n.slice(0, 3)
  const L = limbCurve(j[a], j[b], j[c], soft).map((p, i) => ({
    x: p.x,
    y: p.y,
    z: p.z,
    u: i / SEGMENTS,
    r: girth(WIDE[k], i / SEGMENTS),
  }))
  L.push({ x: j[c].x, y: j[c].y, z: j[c].z, u: 1, r: TIP[k] })
  return L
}

/** Torso and head in the same way. */
export const trunkBeads = j => [
  ...limbCurve(j.hip, j.mid, j.neck, 1).map((p, i) => ({
    x: p.x,
    y: p.y,
    z: p.z,
    u: i / SEGMENTS,
    r: girth(WIDE.torso, i / SEGMENTS),
  })),
  { x: j.head.x, y: j.head.y, z: j.head.z, u: 1, r: SKULL },
]

/** How far the surface is from the joint, where a blow may land. */
export const THICK = { head: 0.43, chest: 0.27, f1: 0.2 }
