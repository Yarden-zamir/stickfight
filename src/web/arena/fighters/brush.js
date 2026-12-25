import { SEGMENTS, girth } from './skeleton.js'
import { INK } from '../lib/materials.js'
import { TAU, V3, clamp } from '../lib/math.js'
import * as THREE from '../vendor/three.js'

/** Sides of the tube. */
const FACETS = 10
// The frame that travels along the stroke: direction, normal, the third axis, and the centre
const tA = V3()
const tN = V3()
const tB = V3()
const tP = V3()

/** A brush stroke: a tube along SEGMENTS + 1 points whose width follows a profile. The outline is a second, wider tube seen from inside. */
export function stroke(parent, mat, width, ink = 0.045) {
  const rows = SEGMENTS + 5
  const make = m => {
    const g = new THREE.BufferGeometry()
    const n = rows * FACETS
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    const ix = []
    for (let i = 0; i < rows - 1; i++)
      for (let k = 0; k < FACETS; k++) {
        const a = i * FACETS + k
        const b = i * FACETS + ((k + 1) % FACETS)
        ix.push(a, b, a + FACETS, b, b + FACETS, a + FACETS)
      }
    g.setIndex(ix)
    const q = new THREE.Mesh(g, m)
    q.frustumCulled = false
    parent.add(q)
    return q
  }
  const m = make(mat)
  const o = ink ? make(INK) : null
  m.castShadow = true
  const w = u => girth(width, u)
  const row = [[-1, 0.04], [-0.72, 0.7], ...Array.from({ length: SEGMENTS + 1 }, () => [0, 1]), [0.72, 0.7], [1, 0.04]]
  return {
    m,
    show(v) {
      m.visible = v
      if (o) o.visible = v
    },
    set(pts, scale = 1) {
      tN.set(0, 0, 1)
      for (let i = 0; i < rows; i++) {
        const k = clamp(i - 2, 0, SEGMENTS)
        const a = pts[Math.max(0, k - 1)]
        const b = pts[Math.min(SEGMENTS, k + 1)]
        tA.copy(b).sub(a)
        if (tA.lengthSq() < 1e-9) tA.set(0, 1, 0)
        tA.normalize()
        tN.addScaledVector(tA, -tN.dot(tA))
        if (tN.lengthSq() < 1e-4) tN.set(tA.y, -tA.x, 0)
        tN.normalize()
        tB.crossVectors(tA, tN)
        const base = w(k / SEGMENTS) * scale
        for (const [q, extra] of o
          ? [
              [m, 0],
              [o, ink],
            ]
          : [[m, 0]]) {
          const R = base + extra
          const pos = q.geometry.attributes.position
          const nor = q.geometry.attributes.normal
          tP.copy(pts[k]).addScaledVector(tA, row[i][0] * R)
          for (let c = 0; c < FACETS; c++) {
            const h = (c / FACETS) * TAU
            const x = Math.cos(h)
            const y = Math.sin(h)
            const nx = tN.x * x + tB.x * y
            const ny = tN.y * x + tB.y * y
            const nz = tN.z * x + tB.z * y
            const l = R * row[i][1]
            const at = i * FACETS + c
            const t = row[i][0]
            pos.setXYZ(at, tP.x + nx * l, tP.y + ny * l, tP.z + nz * l)
            nor.setXYZ(at, nx * row[i][1] + tA.x * t, ny * row[i][1] + tA.y * t, nz * row[i][1] + tA.z * t)
          }
        }
      }
      for (const q of o ? [m, o] : [m]) {
        q.geometry.attributes.position.needsUpdate = true
        q.geometry.attributes.normal.needsUpdate = true
      }
    },
  }
}
