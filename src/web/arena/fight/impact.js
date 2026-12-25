import { TAU, V3, clamp, random } from '../lib/math.js'
import { GOLD, calm } from '../lib/ring.js'

const atLeast = (feel, values) => {
  for (const key in values) feel[key] = Math.max(feel[key], values[key])
}

/** Light, sparks, sound and camera of a blow. Everything grows with its weight. */
export function createImpact({ show, feel, sound, stage, sparkles, flashes, rubble }) {
  const { burst, spray, spark } = sparkles
  const { star, orb, ring } = flashes
  const { pan, flashLight } = stage
  const { debris, crater } = rubble

  /** 5 damage is .2, 10 is .4, 18 is .6, 30 is .8, 45 is 1. */
  const weightOf = damage => clamp(Math.sqrt(Math.max(0, damage - 3) / 42))

  /** A blow inside a flurry: quick and light, so that the last one stands out. */
  function lightBlow(point, { weight, color, force, move, source }) {
    burst(point, 9, [color, '#ffffff', GOLD], 9)
    spray(point, force, 6, ['#ffffff', color], 13)
    star(point, color, 1.5, 0.09)
    atLeast(feel, { shake: 0.1, freeze: 0.028, cheer: 0.3 })
    if (!calm) {
      feel.kickSpeed.addScaledVector(force, 6)
      atLeast(feel, { punch: 0.22 })
    }
    sound.play('impact', { move, h: weight, side: source }, pan(point))
  }

  /** force is the direction of the blow. big adds the negative flash, the speed lines and a crater. */
  function heavyBlow(point, { weight, color, force, move, source, big }) {
    burst(point, Math.round(8 + weight * 34), [color, '#ffffff', GOLD], 9 + weight * 12)
    spray(point, force, Math.round(4 + weight * 15), ['#ffffff', color, GOLD], 11 + weight * 17)
    star(point, color, 1.1 + weight * 2.3, 0.07 + weight * 0.05)
    if (weight > 0.35) orb(point, color, 1 + weight * 3, 0.24 + weight * 0.2)
    ring(point, '#ffffff', 1.4 + weight * 4.4, { life: 0.24 + weight * 0.24 })
    if (point.y < 3 && weight > 0.3) ring(point, color, 1.5 + weight * 8.5, { flat: true, life: 0.35 + weight * 0.35 })
    if (point.y < 3.4) {
      debris(V3(point.x, 0.1, point.z), Math.round(weight * 26), 3 + weight * 7)
      if (big) crater(point.x, 0.8 + weight * 1.6, point.z)
      if (weight > 0.45 && !calm) dustRing(point, 3 + weight * 6)
    }
    atLeast(feel, {
      shake: 0.08 + weight * 0.72,
      freeze: 0.045 + weight * 0.15,
      punch: 0.15 + weight,
      cheer: 0.3 + weight,
    })
    if (!calm) feel.kickSpeed.addScaledVector(force, 5 + weight * 26)
    if (big) {
      feel.negative = 0.05
      atLeast(feel, { flash: 0.06 + weight * 0.12 })
      feel.speedLines = weight
    }
    flashLight.position.copy(point)
    flashLight.position.z += 4
    flashLight.color.set(color)
    flashLight.intensity = 10 + weight * 38
    sound.play('impact', { move, h: weight, side: source }, pan(point))
    if (weight > 0.78) show.after(0.36, () => sound.play('ooh'))
  }

  function dustRing({ x, z }, speed) {
    for (let i = 0; i < 18; i++) {
      const a = random(TAU)
      const velocity = V3(Math.cos(a) * speed, random(1.2, 0.2), Math.sin(a) * speed)
      spark(V3(x, 0.15, z), velocity, '#c9b79d', random(0.8, 0.35), random(0.7, 0.35), 0, 3.4)
    }
  }

  return { weightOf, lightBlow, heavyBlow }
}
