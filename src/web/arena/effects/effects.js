export function createEffects({ sparkles, rubble, flashes }) {
  const { moveParticles, sparks } = sparkles
  const { moveRocks, rockMesh, rocks, craters } = rubble
  const { growRings, growOrbs, growStars, rings, orbs, stars } = flashes

  /** Everything the effects do by themselves: sparks fall, rocks bounce, rings grow. */
  function updateEffects(dt, rockColor) {
    moveParticles(dt)
    moveRocks(dt)
    rockMesh.material.color.set(rockColor)
    growRings(dt)
    growOrbs(dt)
    growStars(dt)
  }

  function clearEffects() {
    sparks.forEach(p => (p.l = 0))
    rocks.forEach(r => (r.l = 0))
    for (const r of [...rings.list, ...orbs.list, ...stars.list]) {
      r.l = 0
      r.m.visible = false
    }
    craters.list.forEach(c => (c.m.visible = false))
  }

  return { clearEffects, updateEffects }
}
