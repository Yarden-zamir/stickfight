import { TAU, V3, clamp, random } from '../lib/math.js'
import { calm } from '../lib/ring.js'
import * as THREE from '../vendor/three.js'

export function createSparks({ stage }) {
  const { scene } = stage

  // Scratch values, so that a frame allocates little
  const tint = new THREE.Color()

  const SPARKS = 2600

  const sparks = Array.from({ length: SPARKS }, () => ({ l: 0 }))
  const sparkGeometry = new THREE.BufferGeometry()
  const sparkPlaces = new Float32Array(SPARKS * 3)
  const sparkColors = new Float32Array(SPARKS * 4)
  const sparkSizes = new Float32Array(SPARKS)
  let nextSpark = 0
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPlaces, 3))
  sparkGeometry.setAttribute('col', new THREE.BufferAttribute(sparkColors, 4))
  sparkGeometry.setAttribute('size', new THREE.BufferAttribute(sparkSizes, 1))
  const scaleU = { value: 600 }

  const points = new THREE.Points(
    sparkGeometry,
    new THREE.ShaderMaterial({
      uniforms: { s: scaleU },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader:
        'attribute vec4 col;attribute float size;uniform float s;varying vec4 c;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(90.,size*s/-m.z);}',
      fragmentShader:
        'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),1.6);gl_FragColor=vec4(c.rgb*c.a*a*1.7,a*c.a);}',
    }),
  )

  points.frustumCulled = false
  scene.add(points)

  function spark(p, v, color, size = 0.3, life = 0.6, grav = -6, drag = 1.6) {
    const q = sparks[nextSpark++ % SPARKS]
    tint.set(color)
    Object.assign(q, {
      x: p.x,
      y: p.y,
      z: p.z,
      vx: v.x,
      vy: v.y,
      vz: v.z,
      r: tint.r,
      g: tint.g,
      b: tint.b,
      s: size,
      l: life,
      m: life,
      grav,
      drag,
    })
  }

  function burst(p, n, colors, pow = 8, o = {}) {
    if (calm) n = Math.min(n, 12)
    for (let i = 0; i < n; i++) {
      const a = random(TAU)
      const u = random(1, -1)
      const k = Math.sqrt(1 - u * u)
      const v = random(pow, pow * 0.15)
      spark(
        p,
        V3(Math.cos(a) * k * v, u * v + pow * 0.2, Math.sin(a) * k * v),
        colors[i % colors.length],
        random(0.42, 0.12) * (o.size || 1),
        random(o.life || 0.8, 0.2),
        o.grav ?? -7,
      )
    }
  }

  /** Sparks thrown along the blow, each with a short tail, so the direction of the force is visible. */
  function spray(p, d, n, colors, pow) {
    if (calm) n = Math.min(n, 4)
    for (let i = 0; i < n; i++) {
      const v = pow * random(1, 0.35)
      const q = V3(d.x + random(0.42, -0.42), d.y + random(0.5, -0.3), d.z + random(0.42, -0.42)).multiplyScalar(v)
      const z = random(0.3, 0.14)
      const l = random(0.5, 0.22)
      for (let k = 0; k < 4; k++)
        spark(
          V3(p.x - q.x * k * 0.011, p.y - q.y * k * 0.011, p.z - q.z * k * 0.011),
          q,
          colors[i % colors.length],
          z * (1 - k * 0.2),
          l,
          -9,
          2.4,
        )
    }
  }

  function moveParticles(dt) {
    for (let i = 0; i < SPARKS; i++) {
      const p = sparks[i]
      if (p.l > 0) {
        p.l -= dt
        const d = Math.exp(-p.drag * dt)
        p.vx *= d
        p.vz *= d
        p.vy = p.vy * d + p.grav * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        if (p.y < 0.05 && p.vy < 0) {
          p.y = 0.05
          p.vy *= -0.4
        }
      }
      sparkPlaces[i * 3] = p.x || 0
      sparkPlaces[i * 3 + 1] = p.l > 0 ? p.y : -99
      sparkPlaces[i * 3 + 2] = p.z || 0
      sparkColors[i * 4] = p.r || 0
      sparkColors[i * 4 + 1] = p.g || 0
      sparkColors[i * 4 + 2] = p.b || 0
      sparkColors[i * 4 + 3] = p.l > 0 ? clamp((p.l / p.m) * 1.4) : 0
      sparkSizes[i] = p.s || 0
    }
    for (const k in sparkGeometry.attributes) sparkGeometry.attributes[k].needsUpdate = true
  }

  return { spark, scaleU, burst, spray, moveParticles, sparks }
}
