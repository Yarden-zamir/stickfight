import { TAU, clamp, random, seeded } from '../lib/math.js'
import * as THREE from '../vendor/three.js'

export function groundTexture(s, emissive) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')
  g.fillStyle = emissive ? '#000' : s.ground
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < (emissive ? 0 : 900); i++) {
    g.fillStyle = i % 2 ? '#00000014' : '#ffffff12'
    g.fillRect(random(512), random(512), random(16, 2), random(5, 1))
  }
  g.fillStyle = g.strokeStyle = s.spot
  if (s.kind === 'planks') {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#ffffff0d' : '#00000012'
      g.fillRect(0, i * 64, 512, 64)
      g.fillStyle = s.spot
      g.fillRect(0, i * 64, 512, 4)
      g.fillRect((i * 197) % 512, i * 64, 5, 64)
    }
  }
  if (s.kind === 'sand') {
    g.lineWidth = 3
    g.globalAlpha = 0.5
    for (let i = 0; i < 16; i++) {
      g.beginPath()
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, i * 32 + 10 + Math.sin((x / 512) * TAU) * 7)
      g.stroke()
    }
    g.globalAlpha = 1
  }
  if (s.kind === 'craters')
    for (let i = 0; i < 9; i++) {
      g.beginPath()
      g.ellipse(
        seeded(i) * 440 + 36,
        seeded(i + 50) * 440 + 36,
        6 + seeded(i + 90) * 26,
        5 + seeded(i + 90) * 20,
        0,
        0,
        TAU,
      )
      g.fill()
    }
  if (s.kind === 'tiles') {
    g.lineWidth = 5
    for (let i = 0; i <= 4; i++) {
      g.strokeRect(i * 128, -4, 128, 520)
      g.strokeRect(-4, i * 128, 520, 128)
    }
  }
  if (s.kind === 'cracks') {
    g.lineWidth = emissive ? 4 : 9
    if (!emissive) g.strokeStyle = '#160807'
    for (let i = 0; i < 16; i++) {
      let x = seeded(i) * 512
      let y = seeded(i + 30) * 512
      g.beginPath()
      g.moveTo(x, y)
      for (let k = 0; k < 7; k++) {
        x += (seeded(i * 9 + k) - 0.5) * 130
        y += (seeded(i * 5 + k + 77) - 0.5) * 130
        g.lineTo(x, y)
      }
      g.stroke()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(16, 16)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export const roughGround = new THREE.PlaneGeometry(200, 200, 90, 90)
roughGround.rotateX(-Math.PI / 2)

{
  const p = roughGround.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const far = clamp((Math.hypot(x * 0.7, z) - 13) / 22)
    p.setY(i, far * (Math.sin(x * 0.22) * Math.cos(z * 0.19) * 2.2 + Math.sin(x * 0.6 + z * 0.4) * 0.5))
  }
  roughGround.computeVertexNormals()
}

export const flatGround = new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2)
