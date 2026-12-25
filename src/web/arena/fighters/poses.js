import { clamp } from '../lib/math.js'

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
