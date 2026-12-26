import { LIMBS, LONG, bendLimb, limbBeads, trunkBeads } from './skeleton.js'
import { V3 } from '../lib/math.js'

// Nothing may sink into anything: after every pose, each limb is checked along its whole length against its own body and the rival's,
// and swung out of whatever it is in. Bones keep their length, a limb leaves on its own side of the body, and a fist on its target stays there.

/** Air between two parts that touch, in metres. */
const TOUCHING = 0.012

// Scratch values, so that a frame allocates little
const v3 = V3()
const offset = V3()
const wayOut = V3()
const outward = V3()
const pole = V3()

/** Beads of one fighter as the other one sees them. */
const beadsInRig = (list, from, to) =>
  list.map(q => {
    to.rig.worldToLocal(from.rig.localToWorld(v3.set(q.x, q.y, q.z)))
    return { x: v3.x, y: v3.y, z: v3.z, u: q.u, r: q.r }
  })

/** Two torsos and heads never share a place: both fighters give way, half each. */
export function makeRoom(a, b) {
  const A = trunkBeads(a.joints).map(q => ({ ...q, p: a.rig.localToWorld(V3(q.x, q.y, q.z)) }))
  const B = trunkBeads(b.joints).map(q => ({ ...q, p: b.rig.localToWorld(V3(q.x, q.y, q.z)) }))
  const d = b.group.position.clone().sub(a.group.position).setY(0)
  if (d.lengthSq() < 0.01) d.set(a.face, 0, 0)
  d.normalize()
  let push = 0
  for (let i = 0; i < 6; i++) {
    let more = 0
    for (const p of A)
      for (const q of B) {
        const R = p.r + q.r + 0.03
        offset.copy(q.p).sub(p.p).addScaledVector(d, push)
        const l2 = offset.lengthSq()
        if (l2 >= R * R - 1e-6) continue
        const k = offset.dot(d)
        more = Math.max(more, -k + Math.sqrt(Math.max(0, k * k - l2 + R * R)))
      }
    if (!more) break
    push += more
  } // passing one part may meet the next
  if (push > 0) {
    a.group.position.addScaledVector(d, -push / 2)
    b.group.position.addScaledVector(d, push / 2)
    a.group.updateMatrixWorld(true)
    b.group.updateMatrixWorld(true)
  }
}

/** Whether a limb is busy hitting: then its tip stays on the target. */
const isLanding = ({ reach, landing }, kind, tip) =>
  reach > 0.5 && landing && (landing.limb === tip || (landing.move === 'grab' && kind === 'arm'))

export function keepSolid(fighter, rival, dt) {
  const { joints } = fighter
  const posed = {} // where the pose had the joints
  const done = {} // limbs that are out of everything, as beads
  const grounded = fighter.pos.y < 0.05 && !fighter.flip
  const around = {
    own: trunkBeads(joints),
    foe: beadsInRig(trunkBeads(rival.joints), rival, fighter),
    foeLegs: LIMBS.slice(0, 2).flatMap(limb => beadsInRig(limbBeads(rival.joints, limb), rival, fighter)),
    away: awayFrom(rival, fighter),
  }
  for (const [name, , b, c] of LIMBS) {
    posed[b] = joints[b].clone()
    posed[c] = joints[c].clone()
    if (fighter.swerve?.[name]) easeSwerve(fighter, name, Math.exp(-dt * 13))
  }
  for (let pass = 0; pass < 2; pass++)
    for (const limb of LIMBS) {
      const [name] = limb
      const twin = LIMBS.find(other => other[0] !== name && other[0].slice(0, 3) === name.slice(0, 3))
      const other = done[twin[0]] || (pass ? limbBeads(joints, twin) : null)
      swingOut(fighter, limb, wallsFor(joints, limb, around, done, other), around.away, grounded)
      done[name] = limbBeads(joints, limb)
    }
  if (grounded)
    for (const [, , b, c] of LIMBS) {
      joints[b].y = Math.max(0.12, joints[b].y)
      joints[c].y = Math.max(0.15, joints[c].y)
    }
  fighter.swerve = {}
  for (const [name, , b, c] of LIMBS)
    fighter.swerve[name] = { b: joints[b].clone().sub(posed[b]), c: joints[c].clone().sub(posed[c]) }
}

/** The direction out of the rival, seen from this fighter's rig. */
function awayFrom(rival, fighter) {
  const middle = v3.copy(rival.group.position).setY(rival.group.position.y + 1.4)
  return fighter.rig.worldToLocal(middle).clone().sub(fighter.joints.mid).setY(0).normalize().negate()
}

/** Each limb starts from the way out it took a moment ago and eases back from there: no flicker between two ways out. */
function easeSwerve(fighter, name, ease) {
  const { joints, swerve } = fighter
  const [, a, b, c] = LIMBS.find(limb => limb[0] === name)
  const kind = name.slice(0, 3)
  const before = swerve[name]
  if (before.b.lengthSq() + before.c.lengthSq() < 1e-5) return
  const end = joints[c].clone()
  if (!isLanding(fighter, kind, c)) end.addScaledVector(before.c, ease)
  const toward = pole.copy(joints[b]).addScaledVector(before.b, ease).sub(joints[a])
  bendLimb(joints[a], joints[b], joints[c], end, ...LONG[kind], toward, 1)
}

/** What a limb has to stay out of, as [beads, from where on the limb, from where on the beads, which way out]. Roots belong inside the body. */
function wallsFor(joints, [name, , , , , side], { own, foe, foeLegs, away }, done, twin) {
  const arm = name.startsWith('arm')
  if (arm) outward.copy(joints.sh1).sub(joints.sh2)
  else outward.copy(joints.hp1).sub(joints.hp2)
  outward.normalize().multiplyScalar(side)
  const walls = [
    [own, arm ? 0.28 : 0.5, 0, outward],
    [foe, 0.3, 0, away],
  ]
  if (arm) for (const leg of LIMBS.slice(0, 2)) walls.push([done[leg[0]] || limbBeads(joints, leg), 0.28, 0, outward])
  else walls.push([foeLegs, 0.34, 0.34, away])
  if (twin) walls.push([twin, arm ? 0.28 : 0.4, arm ? 0.28 : 0.4, outward])
  return walls
}

/** Swings a limb out of the deepest contact, again and again, until it touches nothing. */
function swingOut(fighter, limb, walls, away, grounded) {
  const { joints } = fighter
  const [name, a, b, c] = limb
  const kind = name.slice(0, 3)
  let held = isLanding(fighter, kind, c)
  for (let i = 0; i < 40; i++) {
    if (i === 12) held = false // rather miss by a hand than sink in
    const worst = deepest(limbBeads(joints, limb), walls, held, away)
    if (!worst) return
    const { bead, wall, way } = worst
    const R = bead.r + wall.r + TOUCHING
    offset.set(bead.x - wall.x, bead.y - wall.y, bead.z - wall.z)
    wayOut.copy(offset).addScaledVector(way, Math.max(0, 0.4 * R - offset.dot(way)))
    if (wayOut.lengthSq() < 1e-6) wayOut.copy(way)
    wayOut.normalize()
    const k = offset.dot(wayOut)
    const lift = (-k + Math.sqrt(Math.max(0, k * k - offset.lengthSq() + R * R))) * 1.1
    // Close to the root the whole limb swings, further out it bends.
    const near = bead.u < 0.5
    const midway = near ? lift / (2 * bead.u) : lift * (held ? 1 / Math.max(0.3, 2 - 2 * bead.u) : 1)
    const tip = held ? 0 : near ? midway * 1.3 : lift
    const mid = joints[b].clone().addScaledVector(wayOut, midway)
    const end = joints[c].clone().addScaledVector(wayOut, tip)
    if (grounded && end.y < 0.15) end.y = 0.15
    bendLimb(joints[a], joints[b], joints[c], end, ...LONG[kind], pole.copy(mid).sub(joints[a]), 1)
  }
}

/** The place where a limb is furthest inside something, or null. */
function deepest(beads, walls, held, away) {
  let worst = null
  let depth = TOUCHING / 2
  for (const [list, from, wallFrom, way] of walls)
    for (const wall of list) {
      if (wall.u < wallFrom) continue
      for (const bead of beads) {
        if (bead.u < from) continue
        const x = bead.x - wall.x
        const y = bead.y - wall.y
        const z = bead.z - wall.z
        const R = bead.r + wall.r
        const d2 = x * x + y * y + z * z
        if (d2 >= R * R) continue
        const deep = R - Math.sqrt(d2)
        if (held && way === away && bead.u > 0.8 && deep < 0.025) continue // a fist on its target may press in a little
        if (deep > depth) {
          depth = deep
          worst = { bead, wall, way }
        }
      }
    }
  return worst
}
