import { TAU, hot } from './math.js'
import { GOLD } from './ring.js'
import * as THREE from '../vendor/three.js'

const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1)
ramp.minFilter = ramp.magFilter = THREE.NearestFilter
ramp.needsUpdate = true
/** Every body is lit in three flat steps, like a drawing. */
export const toon = (color, extra) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra })
export const glow = (color, k = 2) => new THREE.MeshBasicMaterial({ color: hot(color, k), fog: false })
/** The outline: the same shape a little larger, seen from inside. */
export const INK = new THREE.MeshBasicMaterial({ color: '#0c0714', side: THREE.BackSide })
const holeMat = toon('#c98a08')

/** A wheel of cheese, or a slice of it: part runs from 0 to 1. */
export function wheel(r, h, part = 1, body = GOLD) {
  const g = new THREE.Group()
  const shape = new THREE.Shape()
  if (part < 1) shape.moveTo(0, 0)
  shape.absarc(0, 0, r, 0, TAU * part, false)
  if (part < 1) shape.lineTo(0, 0)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelSize: r * 0.05,
    bevelThickness: r * 0.05,
    bevelSegments: 2,
    curveSegments: 28,
  })
  geo.translate(0, 0, -h / 2)
  const m = new THREE.Mesh(geo, toon(body, { emissive: '#7a4a00', emissiveIntensity: 0.5 }))
  const o = new THREE.Mesh(geo, INK)
  o.scale.setScalar(1.05)
  m.castShadow = true
  g.add(m, o)
  for (const [a, d, z] of [
    [0.35, 0.62, 0.15],
    [0.9, 0.3, 0.1],
    [2.1, 0.65, 0.17],
    [3.1, 0.4, 0.13],
    [4, 0.65, 0.12],
    [5.1, 0.55, 0.18],
  ])
    if (a < TAU * part - 0.1)
      for (const q of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.CircleGeometry(z * r, 14), holeMat)
        b.position.set(Math.cos(a) * r * d, Math.sin(a) * r * d, q * (h / 2 + r * 0.055))
        if (q < 0) b.rotation.y = Math.PI
        g.add(b)
      }
  return g
}

export const rockGeo = new THREE.DodecahedronGeometry(1, 0)

export const additive = (color, o) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    ...o,
  })
