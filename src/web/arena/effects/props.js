import { wheel } from '../lib/materials.js'
import { V3, hot, random } from '../lib/math.js'
import * as THREE from '../vendor/three.js'

export function createProps({ stage }) {
  const { scene } = stage

  const boltLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(240 * 3), 3)),
    new THREE.LineBasicMaterial({ color: hot('#aee6ff', 4), fog: false }),
  )

  boltLines.frustumCulled = false
  scene.add(boltLines)
  let boltPoints = 0

  function bolt(p, r) {
    const a = boltLines.geometry.attributes.position
    let q = V3(p.x + random(r, -r) * 0.6, p.y + random(r * 1.7, -r), p.z + random(0.5, -0.2))
    for (let i = 0; i < 6 && boltPoints < 238; i++) {
      const w = q.clone().add(V3(random(0.42, -0.42), random(0.5, -0.5), random(0.2, -0.2)))
      a.setXYZ(boltPoints++, q.x, q.y, q.z)
      a.setXYZ(boltPoints++, w.x, w.y, w.z)
      q = w
    }
  }

  const wedgePool = Array.from({ length: 30 }, () => {
    const w = wheel(0.42, 0.24, 0.14)
    w.visible = false
    scene.add(w)
    return w
  })

  let wedgesUsed = 0

  function wedge(p, s = 1, rot = 0) {
    const w = wedgePool[wedgesUsed++]
    if (!w) return
    w.visible = true
    w.position.copy(p)
    w.scale.setScalar(s)
    w.rotation.set(rot * 0.7, rot, 0.3)
  }

  /** Bolts and wedges live for one frame: whoever wants to see them draws them again. */
  function beginFrame() {
    wedgesUsed = 0
    boltPoints = 0
    wedgePool.forEach(w => (w.visible = false))
  }

  function showBolts() {
    boltLines.geometry.setDrawRange(0, boltPoints)
    boltLines.geometry.attributes.position.needsUpdate = true
    boltLines.visible = boltPoints > 0
  }

  return { bolt, wedge, beginFrame, showBolts }
}
