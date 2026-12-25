import { blowPose, painPose, poseAngles } from './poses.js'
import { THICK, UNIT, skeleton, trunkBeads } from './skeleton.js'
import { V3, clamp } from '../lib/math.js'
import { FLIGHT, LANE, SIDES, isMelee, otherSide, tileX } from '../lib/ring.js'

export function createPaths({ show, fighters }) {
  /** Works out where each fighter goes this beat: start, stand, contact point, end. Paths are continuous from beat to beat. */
  function planPaths() {
    for (const side of SIDES) {
      const fighter = fighters[side]
      const event = fighter.event
      fighter.from = fighter.pos.clone()
      const aloft = event.move === 'fly' || (fighter.fly && !event.dive && event.move !== 'stunned')
      fighter.stand = V3(tileX(event.at ?? event.x), aloft ? FLIGHT : 0, (event.z || 0) * LANE)
      fighter.to = V3(tileX(event.x), event.air ? FLIGHT : 0, (event.z || 0) * LANE)
      fighter.fly = !!event.air
      fighter.drift = V3()
    }
    // One tile apart is closer than two guards are long: give the bodies a little room.
    for (const k of ['stand', 'to']) {
      const a = fighters.a[k]
      const b = fighters.b[k]
      const w = b.clone().sub(a).setY(0)
      const l = w.length()
      const room = 2.5
      if (l < room && Math.abs(a.y - b.y) < 1) {
        if (l < 0.01) w.set(fighters.a.face, 0, 0)
        w.normalize().multiplyScalar((room - l) / 2)
        a.sub(w)
        b.add(w)
      }
    }
    // Every striker stands exactly where the limb of the first contact reaches: both poses are known, so the distance follows from them.
    for (const s of show.score.first === 'b' ? ['b', 'a'] : SIDES) {
      const fighter = fighters[s]
      const rival = fighters[otherSide(s)]
      const c = fighter.blows.find(q => q.kind !== 'miss')
      fighter.contactAt = fighter.stand.clone()
      if (!isMelee(fighter.event)) continue
      const second = show.score.both && s !== show.score.first
      const foe = second ? rival.contactAt : rival.stand
      const d = fighter.stand.clone().sub(foe).setY(0)
      if (d.lengthSq() < 0.01) d.set(-fighter.face, 0, 0)
      d.normalize()
      if (!c) {
        fighter.contactAt.addScaledVector(d, fighter.event.result === 'stuffed' ? -0.3 : -0.9)
        continue
      }
      const waits2 = isMelee(rival.event) && rival.event.result === 'hit' && show.score.both && !second // the rival is still coiled for its own blow
      const gapOf = q => {
        const [n, tw] = blowPose(q)
        const J = skeleton(poseAngles(n, tw))
        const mine = J[q.limb]
        const [m, tw2, mod] =
          q.kind === 'block'
            ? ['brace', 6 + q.side * 14]
            : q.kind === 'caught'
              ? ['parry1', -30]
              : waits2
                ? [rival.event.move + '0', 0]
                : q.move === 'sweep'
                  ? ['idle', 0]
                  : painPose(q)
        const his = skeleton(poseAngles(m, tw2).map((v, i) => v + (mod?.[i] || 0)))
        const at = q.part === 'chest' ? his.neck.clone().lerp(his.hip, 0.35) : his[q.part]
        // An arm that reaches up or down covers less ground: the distance follows from its length and the height difference.
        const leg = q.limb[0] === 'f'
        const root = J[leg ? 'hp1' : 'sh' + q.limb[1]]
        const len = (leg ? 81 : 64) * UNIT * 0.97
        const dy = at.y - root.y
        const far = q.move === 'grab' ? mine.x : root.x + Math.sqrt(Math.max(0.12, len * len - dy * dy))
        // Whatever the arm could reach, two heads and chests need their own room.
        const X1 = trunkBeads(J)
        const X2 = trunkBeads(his)
        let room = 0
        for (const p of X1)
          for (const w of X2) {
            const R = p.r + w.r + 0.05
            const h = R * R - (p.y - w.y) ** 2 - (p.z + w.z) ** 2
            if (h > 0) room = Math.max(room, p.x + w.x + Math.sqrt(h))
          }
        return {
          gap: Math.max(
            room,
            { uppercut: 0.8, grab: 1.1, scrap: 1.15, jump_kick: 1 }[q.move] || (q.part === 'head' ? 1.22 : 1.35),
            (q.move === 'jump_kick' ? mine.x : far) + at.x + THICK[q.part] + 0.06,
          ),
          y: at.y - mine.y,
        }
      }
      for (const q of fighter.blows) q.gap = gapOf(q).gap
      const g = gapOf(c)
      fighter.contactAt.copy(foe).addScaledVector(d, c.gap)
      fighter.contactAt.y =
        Math.max(fighter.stand.y, foe.y) -
        (foe.y > fighter.stand.y ? 0.35 : 0) +
        (fighter.event.move === 'jump_kick' ? clamp(g.y, 0.1, 1.2) : 0)
    }
  }

  return { planPaths }
}
