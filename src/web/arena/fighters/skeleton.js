import { DEG, V3, clamp } from '../lib/math.js'

// Scratch values, so that a frame allocates little
const v1 = V3()
const v2 = V3()

/** Metres in one unit of a pose. */
export const UNIT = 0.0188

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

/** Forward kinematics: a pose becomes joint positions. The fighter looks along +x. */
export function skeleton(angles) {
  const v = (o, a, l) => [o[0] + Math.sin(a * DEG) * l, o[1] + Math.cos(a * DEG) * l]
  const d = (o, a, l) => v(o, 180 - a, l)
  const solve = lift => {
    const c = (angles[11] || 0) / 2
    const up = angles[0] + c
    const hip = [0, 78 + lift]
    const mid = v(hip, angles[0] - c, 31)
    const neck = v(mid, up, 31)
    const sh = v(neck, 180 + up, 9)
    const e1 = d(sh, angles[2], 33)
    const h1 = d(e1, angles[2] + angles[3], 31)
    const e2 = d(sh, angles[4], 33)
    const h2 = d(e2, angles[4] + angles[5], 31)
    const k1 = d(hip, angles[6], 41)
    const f1 = d(k1, angles[6] + angles[7], 40)
    const k2 = d(hip, angles[8], 41)
    const f2 = d(k2, angles[8] + angles[9], 40)
    return {
      hip,
      mid,
      neck,
      head: v(neck, up * 0.75, 24),
      sh1: sh,
      sh2: sh,
      e1,
      h1,
      e2,
      h2,
      hp1: hip,
      hp2: hip,
      k1,
      f1,
      k2,
      f2,
    }
  }
  let j = solve(angles[1])
  const low = Math.min(...Object.values(j).map(q => q[1])) - 8
  const open = (angles[12] || 0) * DEG
  if (low < 0) j = solve(angles[1] - low)
  const tw = (angles[10] || 0) * DEG
  const ht = -tw * 0.4
  const off = {
    sh1: [tw, 0.28, 0],
    e1: [tw, 0.28, 0.07],
    h1: [tw, 0.28, 0.02],
    sh2: [tw, -0.28, 0],
    e2: [tw, -0.28, -0.07],
    h2: [tw, -0.28, -0.02],
    hp1: [ht, 0.13, 0],
    k1: [ht, 0.13, 0.07],
    f1: [ht, 0.13, 0.08],
    hp2: [ht, -0.13, 0],
    k2: [ht, -0.13, -0.07],
    f2: [ht, -0.13, -0.08],
  }
  const o = {}
  for (const k in j) {
    const [a, r, z] = off[k] || [0, 0, 0]
    o[k] = V3(j[k][0] * UNIT + Math.sin(a) * r, j[k][1] * UNIT, Math.cos(a) * r + z)
  }
  if (open) {
    // swing every limb outward around the vertical, joint by joint, and rest the head on the floor instead of in it
    for (const [a, b, c, side] of [
      ['sh1', 'e1', 'h1', 1],
      ['sh2', 'e2', 'h2', -1],
      ['hp1', 'k1', 'f1', 0.55],
      ['hp2', 'k2', 'f2', -0.55],
    ]) {
      const w = open * side
      const u = o[b].clone().sub(o[a])
      const v = o[c].clone().sub(o[b])
      const out = q => V3(q.x * Math.cos(w), q.y, Math.abs(q.x) * Math.sin(w))
      o[b].copy(o[a]).add(out(u))
      o[c].copy(o[b]).add(out(v))
    }
    o.head.y = Math.max(o.head.y, 0.4)
  }
  return o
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
