import { poseAngles } from '../../figure/poses.js'
import { clamp, easeInOut } from '../lib/math.js'

/** Numbers in a pose, see poses.js. */
const CHANNELS = 13

/** How many degrees a pose may be off, so that no two look alike. */
const SWAY = [2.5, 1.5, 6, 7, 6, 7, 2.5, 3, 2.5, 3, 4, 5, 0]

/** Upper arms leave a little after the body and forearms a little after them, so every blow travels outward like a whip. */
const LAG = [0, 0, 0.12, 0.3, 0.12, 0.3, 0, 0.14, 0, 0.14, 0, 0.04, 0]

/** How a movement speeds up and slows down. */
export const CURVES = {
  snap: u => 1 - (1 - u) ** 4,
  calm: u => easeInOut(u),
  fall: u => u * u,
  strike: u => 1 - (1 - u) ** 2.2,
}

/** Brings a fighter to a named pose in some seconds and holds it there. A hold keeps creeping a few degrees onward, which keeps it alive. */
export function holdPose(fighter, name, seconds, curve, twist, live, dt, extra, id = name) {
  let k = fighter.keyframe
  if (!k || k.id !== id) {
    // every change of pose is a little different: a few degrees, a little faster or slower
    const u = fighter.dice || Math.random
    const exact = curve === 'exact'
    const loose = exact ? 0.25 : 1
    k = {
      id,
      n: name,
      t: 0,
      d: Math.max(0.001, seconds * (exact ? 1 : 0.84 + u() * 0.4)),
      curve: exact ? 'snap' : curve,
      lag: 0.7 + u() * 0.6,
      off: SWAY.map(a => (u() * 2 - 1) * a * loose),
    }
    const aim = poseAngles(name, twist)
    const from = fighter.angles.slice()
    for (const i of [2, 4]) from[i] += 360 * Math.round((aim[i] - from[i]) / 360) // arms take the short way
    k.from = from
    fighter.keyframe = k
  }
  k.t += dt
  const to = poseAngles(name, twist)
  const u = clamp(k.t / k.d)
  const late = 1 - Math.exp(-Math.max(0, k.t - k.d) * 2.2)
  const fl = fighter.flinch
  const kick = fl ? Math.exp(-fl.t / 0.1) * (1 - Math.exp(-fl.t / 0.012)) : 0
  if (fl && (fl.t += dt) > 0.7) fighter.flinch = null
  for (let i = 0; i < CHANNELS; i++) {
    const goal = to[i] + k.off[i] + (extra?.[i] || 0)
    const go = goal - k.from[i]
    const w = LAG[i] * 0.55 * k.lag
    const v = CURVES[k.curve](clamp((u - w) / (1 - w)))
    fighter.angles[i] =
      k.from[i] + go * v + clamp(go * 0.06, -4, 4) * late + (live?.[i] || 0) * v + (fl ? fl.v[i] * kick : 0)
  }
}

/** Straight to the last frame of a pose: the contact of a blow is never in between. */
export const snapToPose = (fighter, name, twist = 0, extra, id = name) => {
  fighter.keyframe = {
    id,
    n: name,
    from: fighter.angles.slice(),
    t: 1,
    d: 0.001,
    curve: 'snap',
    lag: 1,
    off: SWAY.map(() => 0),
  }
  fighter.angles = poseAngles(name, twist).map((v, i) => v + (extra?.[i] || 0))
}
