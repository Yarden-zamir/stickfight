import { clamp } from '../lib/math.js'

// Pose angles in degrees: 0 hangs down, positive swings toward the opponent. A pose with a 0 at the end of its name is the wind-up.
// [lean, lift, frontArm, frontElbow, backArm, backElbow, frontLeg, frontKnee, backLeg, backKnee]
export const POSES = {
  // Standing
  idle: [10, -8, 34, 104, 10, 118, 34, -34, -30, -20],
  hover: [16, 8, 38, 62, -38, 58, 18, -46, -22, -40],
  face: [4, -4, 30, 96, 44, 84, 26, -14, -26, -10],
  dizzy: [22, -14, 12, 8, -6, 10, 24, -34, -16, -34],
  win: [-6, 4, 172, 4, -30, 60, 22, -8, -22, -8],
  win2: [-6, 4, 172, 4, 150, 8, 22, -8, -22, -8],
  sad: [36, -26, 8, 4, 2, 4, 34, -60, -14, -46],

  // Struck: blows fold a body around the place they land
  chin: [-3, 4, 10, 40, -30, 40, 24, -26, -14, -34],
  reel: [-7, -8, 34, 46, 2, 60, 34, -30, -18, -38],
  stagger: [-9, -10, 60, 30, -46, 40, 48, -40, -34, -30],
  fold: [26, -18, 44, 62, 28, 72, 40, -48, -14, -46],
  gut: [30, -10, 74, 16, 52, 24, 34, -30, -12, -40],
  burn: [26, -16, 120, 40, 96, 60, 44, -50, -40, -20],
  trip: [-34, -14, -70, 20, 66, 30, 78, 6, 56, 14],
  launch: [-40, 22, -40, -24, -96, -10, 30, -46, -12, -58],
  fly: [-24, 34, 92, 6, 100, 8, 82, -16, 62, -30],

  // On the floor and up again
  down: [-86, -64, 82, 8, -98, -14, 86, 4, 132, -98],
  sprawl: [-85, -64, 88, 4, -98, 10, 136, -104, 80, 10],
  flop: [-74, -64, 100, -6, -104, 10, 154, -30, 132, -44],
  plant: [112, -30, -66, -30, -88, 8, 18, -104, -6, -86],
  situp: [-34, -60, 70, 10, -62, 14, 70, -62, 52, -84],
  kneel: [30, -44, 52, 26, 16, 40, 80, -98, -8, -88],
  crouch: [34, -34, 30, 60, -10, 80, 62, -84, -14, -62],

  // Punches
  jab0: [-8, -10, 6, 130, -20, 120, 30, -34, -28, -22],
  jab: [9, 4, 98, 0, 16, 124, 26, -16, -30, -4],
  jab2: [11, 4, 18, 124, 98, 0, 26, -16, -30, -4],
  low: [34, -20, 74, 4, 16, 112, 52, -56, -42, -14],
  low2: [38, -20, 20, 112, 72, 4, 52, -56, -42, -14],
  cross: [15, 2, -14, 100, 100, 0, 32, -20, -36, -4],
  hook: [8, 4, 100, -26, 8, 122, 28, -18, -34, -6],
  uppercut0: [42, -40, -36, 60, 10, 90, 66, -88, -20, -66],
  uppercut: [-8, 16, 142, 14, -40, 50, 60, -90, -16, -14],

  // Kicks
  kick0: [10, -14, 60, 80, -30, 90, 20, -70, -20, -30],
  kick: [-28, 6, 30, 60, -60, 40, 100, 0, -4, -8],
  jump_kick0: [30, -34, -50, 30, -60, 20, 60, -100, -10, -70],
  jump_kick: [-36, 20, 30, 40, -80, 20, 94, 0, 30, -118],
  sweep0: [26, -44, 40, 60, -20, 60, 50, -100, 0, -90],
  sweep: [-38, -52, -50, 0, -100, 0, 86, 0, 60, -120],

  // Holds, throws and the beam
  grab0: [2, -10, -20, 60, -30, 60, 26, -36, -24, -24],
  grab: [30, -8, 96, -6, 84, -4, 48, -38, -38, -4],
  toss: [-24, -4, 168, 6, 158, 10, 30, -24, -30, -14],
  cheese_throw0: [-16, -10, -70, -40, -86, -30, 24, -26, -34, -18],
  cheese_throw: [26, -8, 90, 0, -60, 30, 46, -36, -40, -4],
  cheese_throw2: [22, -8, -40, 40, 90, 0, 46, -36, -40, -4],
  fondue0: [18, -28, -50, 70, -64, 84, 56, -64, -38, -26],
  fondue: [20, -20, 92, -2, 86, 0, 54, -52, -44, -8],

  // Guards
  block: [16, -20, 74, 100, 58, 112, 44, -52, -38, -20],
  brace: [2, -24, 70, 96, 54, 108, 50, -56, -44, -10],
  parry: [16, -18, 118, 40, -70, 50, 52, -48, -46, -10],
  parry1: [-4, -8, 70, 110, 40, 120, 30, -34, -30, -20],
  dodge: [-20, 0, 60, 110, 40, 110, 80, -120, 60, -120],

  // Moves
  lunge: [44, -16, -46, 30, -84, 14, 78, -58, -52, -14],
  dash: [54, 6, -80, 10, -104, 6, 70, -92, -46, -30],
  sidestep: [22, -22, 60, 70, -50, 50, 50, -70, -40, -40],
  fly0: [30, -36, -40, 20, -60, 20, 50, -84, -20, -74],
  rise: [-4, 14, 10, 14, -10, 14, 12, -26, -10, -30],
  charge0: [30, -34, 20, 120, 0, 120, 56, -74, -36, -54],
  charge: [-10, -22, 40, 96, -58, 80, 48, -52, -46, -16],
  nibble: [2, -10, 118, 118, 30, 70, 26, -28, -26, -18],
}
POSES.scrap = POSES.jab2
POSES.scrap0 = POSES.uppercut0
POSES.rest = POSES.charge
POSES.retreat = POSES.dodge

// How far the spine curls: positive folds forward, negative arches back.
const BEND = {
  chin: -10,
  reel: -16,
  fold: 48,
  low: 30,
  low2: 30,
  cross: 2,
  hook: 2,
  stagger: -12,
  sprawl: -20,
  flop: -24,
  plant: 20,
  dizzy: 40,
  idle: 10,
  hover: 14,
  gut: 58,
  launch: -52,
  fly: 56,
  trip: -20,
  down: -10,
  situp: 34,
  kneel: 30,
  crouch: 30,
  block: 26,
  brace: 34,
  jab: 2,
  jab2: 2,
  scrap: 16,
  jab0: -10,
  kick: -26,
  kick0: 26,
  jump_kick: -22,
  jump_kick0: 40,
  uppercut: -34,
  uppercut0: 48,
  scrap0: 40,
  sweep: -14,
  sweep0: 40,
  grab: 18,
  grab0: -14,
  toss: -38,
  cheese_throw: 14,
  cheese_throw0: -28,
  cheese_throw2: 12,
  fondue: 16,
  fondue0: 34,
  charge: -16,
  charge0: 44,
  sidestep: 24,
  dash: -14,
  lunge: -16,
  dodge: -20,
  sad: 40,
  win: -18,
  win2: -20,
  burn: 24,
  parry: 14,
  parry1: -8,
  fly0: 40,
  rise: -14,
  nibble: 6,
}

// How far limbs open sideways, in degrees. Only bodies on the floor need it: that is what makes them lie instead of lean.
const SPLAY = { down: 64, sprawl: 72, flop: 52, plant: 30, situp: 26 }

export const poseAngles = (n, tw = 0) => [...POSES[n], tw, BEND[n] || 0, SPLAY[n] || 0]
// Shoulders turn into each blow: degrees around the spine, wind-up then strike.
export const TWIST = {
  jab: [-30, 38],
  scrap: [60, -55],
  kick: [50, -40],
  jump_kick: [-20, 30],
  uppercut: [-45, 50],
  sweep: [40, -30],
  grab: [-20, 0],
  cheese_throw: [-40, 30],
  fondue: [-55, 10],
  parry: [-30, 45],
  block: [10, 10],
}

/** The pose that delivers a contact. */
export function blowPose(blow) {
  const T = TWIST[blow.move] || [0, 0]
  if (blow.move === 'jab')
    return blow.last
      ? blow.limb === 'h2'
        ? ['cross', -52]
        : ['hook', 50]
      : blow.part === 'chest'
        ? blow.limb === 'h2'
          ? ['low2', -38]
          : ['low', 36]
        : blow.limb === 'h2'
          ? ['jab2', -36]
          : ['jab', 38]
  return [blow.move, T[1]]
}

/** The pose of a body that takes it: where it hits, from which side, and how worn out it already is. */
export function painPose(blow) {
  if (blow.move === 'uppercut') return ['chin', 0]
  if (blow.move === 'sweep') return ['trip', 0]
  const tired = Math.min(1, blow.i / 3)
  const w = clamp(blow.n / 14, 0.35, 1)
  if (blow.part === 'chest')
    return [
      blow.move === 'grab' || blow.move === 'kick' ? 'gut' : 'fold',
      blow.side * -24,
      [8 * w, -6 * w, -20 * tired, 0, -16 * tired, 0, 0, 0, 0, 0, 0, 10 * w],
    ]
  return [
    blow.last ? 'stagger' : 'reel',
    blow.side * (30 + 26 * w),
    [-8 * w, 0, -26 * tired, 0, -22 * tired, 0, 0, 0, 0, 0, 0, -10 * w],
  ] // the guard drops as the punches add up
}

/** A flinch on top of whatever the body is doing: it comes at once and fades, it never swings back. */
export const flinchAngles = (blow, scale) => {
  const z = blow.side || 1
  return (
    blow.part === 'chest'
      ? [16, -8, -12, 14, -12, 14, 0, -8, 0, -8, z * -16, 30, 0]
      : [-16, -2, -8, 0, -14, 0, 0, 0, 0, 0, z * 34, -26, 0]
  ).map(v => v * scale)
}

/** Back on the feet: lie, sit up, one knee, stand. Runs on its own clock, so it carries over from beat to beat. */
const lyingPose = fighter =>
  fighter.floorT < 0.11 && fighter.floor !== 'plant'
    ? ['flop', 0.07, 'strike', 0]
    : [fighter.floor || 'down', fighter.floor === 'plant' ? 0.14 : 0.17, 'fall', 0]

export const getUpPose = fighter =>
  fighter.floorClock < 0.32
    ? lyingPose(fighter)
    : fighter.floorClock < 0.54
      ? [fighter.floor === 'plant' ? 'kneel' : 'situp', 0.2, 'calm']
      : fighter.floorClock < 0.76
        ? ['kneel', 0.18, 'calm']
        : ['crouch', 0.14, 'calm']

// Between blows nobody stands still: fighters drift around their spot, change their stance and keep their distance alive.
export const STANCES = [
  null,
  [5, -7, -16, 14, 10, -12, 8, -10, 2, -6, 14, 4, 0],
  [-5, 2, 12, -8, -10, 8, -8, 8, 6, 6, -12, -6, 0],
  [2, -4, 22, -26, 4, -20, 4, -6, -4, -4, 6, 6, 0],
]
