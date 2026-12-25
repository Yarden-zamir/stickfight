import * as THREE from 'three'

export const TAU = Math.PI * 2
/** From a to b as t runs from 0 to 1. */
export const lerp = (a, b, t) => a + (b - a) * t
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const easeOut = t => (t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) ** 3)
/** A random number between b and a. */
export const random = (a = 1, b = 0) => b + Math.random() * (a - b)
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** A color brighter than white can be, so that it glows. */
export const hot = (c, k) => new THREE.Color(c).multiplyScalar(k)

/** Always the same number between 0 and 1 for the same n. */
export const seeded = n => {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

export const DEG = Math.PI / 180

export const easeInOut = t => {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}

/** Rises from a and falls again until b. */
export const bell = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI))

/** From one angle to another, the short way around. */
export const shortestTurn = (from, to) => {
  let d = (to - from) % TAU
  if (d > Math.PI) d -= TAU
  if (d < -Math.PI) d += TAU
  return d
}

/** lerp with a soft start and end. */
export const glide = (a, b, x) => a + (b - a) * easeInOut(x)

/** Draws from [thing, weight] pairs. roll is a number from 0 to 1. */
export function drawWeighted(pairs, roll) {
  let x = roll * pairs.reduce((sum, [, weight]) => sum + weight, 0)
  for (const [thing, weight] of pairs) {
    x -= weight
    if (x <= 0) return thing
  }
  return pairs.at(-1)?.[0]
}
