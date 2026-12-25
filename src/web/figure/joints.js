// Where the joints of a body are in a pose. Plain numbers, so that the cards need no 3D library.

/** Metres in one unit of a pose. */
export const UNIT = 0.0188
const DEG = Math.PI / 180

/** Joint, how far it sits from the spine, and how far off the line of its limb. Left is 1, right is 2. */
const SHOULDER = 0.28
const HIP = 0.13
const WIDTHS = {
  sh1: [SHOULDER, 0],
  e1: [SHOULDER, 0.07],
  h1: [SHOULDER, 0.02],
  sh2: [-SHOULDER, 0],
  e2: [-SHOULDER, -0.07],
  h2: [-SHOULDER, -0.02],
  hp1: [HIP, 0],
  k1: [HIP, 0.07],
  f1: [HIP, 0.08],
  hp2: [-HIP, 0],
  k2: [-HIP, -0.07],
  f2: [-HIP, -0.08],
}
/** A limb from its root to its tip, and how far it opens sideways when the body lies. */
const LIMBS = [
  ['sh1', 'e1', 'h1', 1],
  ['sh2', 'e2', 'h2', -1],
  ['hp1', 'k1', 'f1', 0.55],
  ['hp2', 'k2', 'f2', -0.55],
]

const up = ([x, y], angle, length) => [x + Math.sin(angle * DEG) * length, y + Math.cos(angle * DEG) * length]
const down = (from, angle, length) => up(from, 180 - angle, length)

/** The body seen from the side, in units, with the hips at a height. */
function sideView(angles, lift) {
  const [lean, , arm1, elbow1, arm2, elbow2, leg1, knee1, leg2, knee2, , bend = 0] = angles
  const chest = lean + bend / 2
  const hip = [0, 78 + lift]
  const mid = up(hip, lean - bend / 2, 31)
  const neck = up(mid, chest, 31)
  const shoulder = up(neck, 180 + chest, 9)
  const e1 = down(shoulder, arm1, 33)
  const e2 = down(shoulder, arm2, 33)
  const k1 = down(hip, leg1, 41)
  const k2 = down(hip, leg2, 41)
  return {
    hip,
    mid,
    neck,
    head: up(neck, chest * 0.75, 24),
    sh1: shoulder,
    sh2: shoulder,
    e1,
    h1: down(e1, arm1 + elbow1, 31),
    e2,
    h2: down(e2, arm2 + elbow2, 31),
    hp1: hip,
    hp2: hip,
    k1,
    f1: down(k1, leg1 + knee1, 40),
    k2,
    f2: down(k2, leg2 + knee2, 40),
  }
}

/** Forward kinematics: a pose becomes joint positions { x, y, z } in metres. The fighter looks along +x and stands on y = 0. */
export function jointsOf(angles) {
  let flat = sideView(angles, angles[1])
  const lowest = Math.min(...Object.values(flat).map(([, y]) => y)) - 8
  if (lowest < 0) flat = sideView(angles, angles[1] - lowest)
  const twist = (angles[10] || 0) * DEG
  const joints = {}
  for (const name in flat) {
    const [x, y] = flat[name]
    const [width, off] = WIDTHS[name] || [0, 0]
    const turn = /^(sh|e|h)\d$/.test(name) ? twist : -twist * 0.4 // the hips turn against the shoulders
    joints[name] = { x: x * UNIT + Math.sin(turn) * width, y: y * UNIT, z: Math.cos(turn) * width + off }
  }
  if (angles[12]) spread(joints, angles[12] * DEG)
  return joints
}

/** Swings every limb outward around the vertical, joint by joint, and rests the head on the floor instead of in it. */
function spread(joints, open) {
  for (const [a, b, c, side] of LIMBS) {
    const turn = open * side
    const bone = (from, to) => {
      const x = to.x - from.x
      return { x: x * Math.cos(turn), y: to.y - from.y, z: Math.abs(x) * Math.sin(turn) }
    }
    const add = (from, { x, y, z }) => ({ x: from.x + x, y: from.y + y, z: from.z + z })
    const lower = bone(joints[b], joints[c])
    joints[b] = add(joints[a], bone(joints[a], joints[b]))
    joints[c] = add(joints[b], lower)
  }
  joints.head.y = Math.max(joints.head.y, 0.4)
}
