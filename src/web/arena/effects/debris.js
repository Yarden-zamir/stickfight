import { rockGeo, toon } from '../lib/materials.js'
import { V3, clamp, random } from '../lib/math.js'
import { calm } from '../lib/ring.js'
import * as THREE from '../vendor/three.js'

export function createDebris({ stage, flashes }) {
  const { scene } = stage
  const { makePool } = flashes

  const ROCKS = 90
  const rockMesh = new THREE.InstancedMesh(rockGeo, toon('#fff'), ROCKS)
  const rocks = Array.from({ length: ROCKS }, () => ({ l: 0 }))
  let nextRock = 0
  rockMesh.castShadow = true
  rockMesh.frustumCulled = false
  scene.add(rockMesh)

  function debris(p, n, pow = 7) {
    if (calm) n = Math.min(n, 5)
    for (let i = 0; i < n; i++)
      Object.assign(rocks[nextRock++ % ROCKS], {
        x: p.x + random(0.6, -0.6),
        y: Math.max(0.1, p.y),
        z: p.z + random(0.6, -0.6),
        vx: random(pow, -pow) * 0.7,
        vy: random(pow * 1.3, pow * 0.4),
        vz: random(pow, -pow) * 0.6,
        s: random(0.26, 0.06),
        l: random(2.2, 1),
        a: random(6),
        float: false,
      })
  }

  function levitate(x, z = 0) {
    Object.assign(rocks[nextRock++ % ROCKS], {
      x: x + random(2.4, -2.4),
      y: 0,
      z: z + random(1.6, -1.6),
      vx: 0,
      vy: random(2.2, 0.8),
      vz: 0,
      s: random(0.16, 0.05),
      l: 1,
      a: random(6),
      float: true,
    })
  }

  const craters = makePool(
    10,
    () =>
      new THREE.Mesh(
        new THREE.CircleGeometry(1, 11),
        new THREE.MeshBasicMaterial({
          color: '#0b0610',
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      ),
  )

  function crater(x, r, z = 0) {
    const c = craters.next()
    c.m.visible = true
    c.m.rotation.set(-Math.PI / 2, 0, random(6))
    c.m.position.set(x, 0.02, z + random(0.2, -0.2))
    c.m.scale.set(r, r * 0.6, 1)
  }

  const rockMatrix = new THREE.Matrix4()
  const rockTurn = new THREE.Quaternion()
  const rockAngles = new THREE.Euler()

  function moveRocks(dt) {
    for (let i = 0; i < ROCKS; i++) {
      const r = rocks[i]
      if (r.l > 0) {
        r.l -= dt
        if (!r.float) r.vy -= 18 * dt
        r.x += r.vx * dt
        r.y += r.vy * dt
        r.z += r.vz * dt
        r.a += dt * 5
        if (r.y < r.s * 0.6 && r.vy < 0) {
          r.y = r.s * 0.6
          r.vy *= -0.35
          r.vx *= 0.6
          r.vz *= 0.6
        }
      }
      const size = r.l > 0 ? r.s * clamp(r.l * 3) : 0.001
      rockMatrix.compose(
        V3(r.x || 0, r.l > 0 ? r.y : -50, r.z || 0),
        rockTurn.setFromEuler(rockAngles.set(r.a || 0, r.a || 0, 0)),
        V3(size, size, size),
      )
      rockMesh.setMatrixAt(i, rockMatrix)
    }
    rockMesh.instanceMatrix.needsUpdate = true
  }

  return { debris, crater, levitate, moveRocks, rockMesh, rocks, craters }
}
