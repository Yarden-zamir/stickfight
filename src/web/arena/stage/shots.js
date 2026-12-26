import { jointAt } from '../fighters/skeleton.js'
import { V3, clamp, glide } from '../lib/math.js'

/**
 * Shots with a purpose, chosen like a fight scene: show the ground, get close before the blow, cut on the hit, follow the body.
 * Each one moves the goal of the camera and answers how fast the camera follows it.
 * hero: the fighter it is about. age: seconds since it began. side: 1 or -1. r: its own random number.
 */
export function createShots({ show, a, b, camera, goal, frameUp, fightLine, swing, drama }) {
  return {
    /** Both fighters and the ground they have. */
    wide({ side, age, r }) {
      const { d, n, mid, up } = fightLine()
      const az = side * (0.12 + r * 0.34) + age * 0.05 * side
      goal.fov = 36
      goal.look.copy(mid).setY(1.9 + up * 0.45)
      goal.place
        .copy(mid)
        .addScaledVector(swing(n, d, az), 9)
        .setY(2 + r * 1.8 + up * 0.4)
      frameUp([a, b])
      return 3
    },
    /** Between two blows: slowly closer. */
    duel({ side, age, r }) {
      const { d, n, mid, up } = fightLine()
      const az = side * (0.1 + r * 0.3)
      const e = drama()
      goal.fov = 40 - e * 4
      goal.look.copy(mid).setY(1.95 + up * 0.45)
      goal.place
        .copy(mid)
        .addScaledVector(swing(n, d, az - age * 0.09 * side), 8.4 - Math.min(1.6, age * (0.5 + e)))
        .setY(1.5 + r * 1.1 + up * 0.4)
      frameUp([a, b], 0.86, 0.76)
      return 2.4
    },
    /** Beside the fight, going with one fighter. */
    track({ hero, side }) {
      const { d, n, mid, up } = fightLine()
      goal.fov = 42
      goal.look
        .copy(mid)
        .lerp(hero.pos, 0.18)
        .setY(1.75 + up * 0.45)
      goal.place
        .copy(mid)
        .lerp(hero.pos, 0.3)
        .addScaledVector(swing(n, d, side * 0.16), 6.6)
        .setY(1.35 + up * 0.5)
      frameUp([a, b])
      return 6
    },
    /** From the floor, a little tilted. */
    low({ side, age, r }) {
      const { d, n, mid, up } = fightLine()
      goal.fov = 52
      goal.roll = side * 0.05 * (1 + drama())
      goal.look.copy(mid).setY(2.05 + up * 0.5)
      goal.place
        .copy(mid)
        .addScaledVector(swing(n, d, side * (0.3 + r * 0.3)), 5.6 - Math.min(0.8, age * 0.8))
        .setY(0.42)
      frameUp([a, b], 0.86, 0.7)
      return 4
    },
    /** Over the shoulder of one fighter onto the other. */
    shoulder({ hero, rival, side, age }) {
      const { n } = fightLine()
      const d = V3().copy(rival.pos).sub(hero.pos).setY(0).normalize()
      goal.fov = 46
      goal.roll = side * 0.03
      goal.look
        .copy(rival.pos)
        .lerp(hero.pos, 0.12)
        .setY(rival.pos.y + 1.85)
      goal.place
        .copy(hero.pos)
        .addScaledVector(d, -3.1 + Math.min(0.5, age * 0.6))
        .addScaledVector(n, 2.5)
        .setY(hero.pos.y + 2.75)
      frameUp([rival], 0.7, 0.62)
      return 5
    },
    /** Close to a face before the blow. */
    face({ hero, rival, side, age }) {
      const { n } = fightLine()
      const d = V3().copy(rival.pos).sub(hero.pos).setY(0).normalize()
      const h = hero.joints.head ? jointAt(hero, 'head') : V3(hero.pos.x, hero.pos.y + 2.4, hero.pos.z)
      goal.fov = 34 - Math.min(5, age * 9)
      goal.roll = -side * 0.05
      goal.look
        .copy(h)
        .addScaledVector(d, 0.35)
        .setY(h.y - 0.12)
      goal.place
        .copy(h)
        .addScaledVector(d, 2.7)
        .addScaledVector(n, 3.5)
        .setY(h.y - 0.35)
      if (camera.aspect < 1) goal.place.sub(goal.look).multiplyScalar(1.5).add(goal.look)
      return 7
    },
    /** From above, to see the lanes. */
    above({ side, age }) {
      const { d, n, mid } = fightLine()
      goal.fov = 40
      goal.look.copy(mid).setY(0.7)
      goal.place
        .copy(mid)
        .addScaledVector(swing(n, d, side * 0.25 + age * 0.08), 6)
        .setY(8.4)
      frameUp([a, b])
      return 4
    },
    /** Swings around with every punch. */
    flurry({ hero, side }) {
      const { d, n, mid, up } = fightLine()
      const k = show.score.list.filter(c => c.t <= show.t && c.by === hero.side).length
      goal.fov = 41 - k * 0.8
      goal.look.copy(mid).setY(1.95 + up * 0.45)
      goal.place
        .copy(mid)
        .addScaledVector(swing(n, d, side * (-0.3 + k * 0.15)), 6.6 - k * 0.22)
        .setY(1.5 + k * 0.08 + up * 0.4)
      frameUp([a, b], 0.86, 0.78)
      return 7
    },
    /** Somebody gets cheese from the stands. */
    pelted({ hero, side }) {
      const { n } = fightLine()
      goal.fov = 46
      goal.look.copy(hero.pos).setY(hero.pos.y + 2.25)
      goal.place
        .copy(hero.pos)
        .addScaledVector(n, 7.2)
        .setY(hero.pos.y + 1.5)
      goal.place.x += side * 0.9
      frameUp([hero], 0.62, 0.5)
      return 7
    },
    /** Around both after a heavy blow. */
    orbit({ side, age }) {
      const { d, n, mid, up } = fightLine()
      goal.fov = 44
      goal.roll = side * 0.045 * (1 + drama())
      goal.look.copy(mid).setY(1.8 + up * 0.5)
      goal.place
        .copy(mid)
        .addScaledVector(swing(n, d, side * glide(-0.55, 0.5, age / 0.75)), 6.6)
        .setY(1 + up * 0.3)
      frameUp([a, b], 0.88, 0.78)
      return 8
    },
    /** Follows a body into the air. */
    launch({ hero, rival, side }) {
      const { n } = fightLine()
      goal.fov = 50
      goal.roll = side * 0.07
      goal.look
        .copy(hero.pos)
        .lerp(rival.pos, 0.28)
        .setY(1.4 + hero.pos.y * 0.62)
      goal.place
        .copy(hero.pos)
        .lerp(rival.pos, 0.4)
        .addScaledVector(n, 7.4)
        .setY(0.55 + hero.pos.y * 0.1)
      frameUp([a, b], 0.92, 0.84)
      return 9
    },
    /** Waits where the body comes down. */
    ground({ hero, rival, side }) {
      const { n } = fightLine()
      const d = V3().copy(hero.to).sub(rival.pos).setY(0).normalize()
      goal.fov = 50
      goal.roll = -side * 0.06
      goal.look.copy(hero.pos).setY(hero.pos.y * 0.8 + 0.95)
      goal.place.copy(hero.to).addScaledVector(d, 1.9).addScaledVector(n, 5.2).setY(0.42)
      goal.place.x = clamp(goal.place.x, -10.6, 10.6)
      frameUp(hero.event.hp <= 0 && rival.event.hp <= 0 ? [hero, rival] : [hero], 0.8, 0.78)
      return 8
    },
    /** Along the beam. */
    beam({ hero, rival, side }) {
      const { n, d } = fightLine()
      goal.fov = 46
      goal.roll = side * 0.05
      goal.look
        .copy(hero.pos)
        .lerp(rival.pos, 0.5)
        .setY(1.9 + hero.pos.y * 0.5)
      goal.place
        .copy(hero.pos)
        .lerp(rival.pos, 0.32)
        .addScaledVector(swing(n, d, -hero.face * 0.5), 7.2)
        .setY(1.2 + hero.pos.y * 0.3)
      frameUp([a, b], 0.9, 0.8)
      return 6
    },
  }
}
