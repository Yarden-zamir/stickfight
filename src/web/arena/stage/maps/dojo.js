import { toon, glow } from '../../lib/materials.js'
import { hot, seeded } from '../../lib/math.js'
import { NOISE, VUV, clockU } from '../../lib/shaders.js'
import { SIDES3, ridge } from './kit.js'
import * as THREE from '../../vendor/three.js'

/** Dojo: covered galleries with cushions, a red sun and a waterfall at dawn. */
export const dojo = {
  name: 'Dojo',
  sky: ['#5d86d8', '#ffc4ae', '#fff1d8'],
  ground: '#dccaa2',
  spot: '#c4ae82',
  kind: 'sand',
  fog: '#f3cdb8',
  sun: '#fff0d2',
  fill: '#b08fd0',

  build({ put, box, cyl, ball, disc, live, side, seat, events, g }) {
    const seats = []
    const wood = toon('#a8744a')
    const floor = toon('#c99a68')
    const red = toon('#c8432e')
    const tile = toon('#3c6478')
    const pads = [toon('#b8503c'), toon('#4f5f9a')]
    for (const s of SIDES3) {
      const p = side(s)
      const L = s.L + (s.n ? 1 : 2)
      const n = s.n ? 6 : 12
      box(L, 0.9, 4.4, wood, 0, 0.45, -2, p)
      box(L, 0.14, 4.6, floor, 0, 0.95, -2, p)
      box(L - 0.4, 0.75, 1.7, floor, 0, 1.3, -3.2, p)
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) * 2.05
        cyl(0.72, 0.78, 0.2, pads[i % 2], u, 1.1, -0.85, 18, p)
        seats.push(seat(s, u, 1.2, 0.85, 0))
        if (i < n - 1) seats.push(seat(s, u + 1.02, 1.68, 2.9, 1))
      }
      const roof = new THREE.Shape()
      roof.moveTo(1.3, 4.1)
      roof.quadraticCurveTo(-0.5, 4.35, -2, 5.5)
      roof.quadraticCurveTo(-3.5, 4.35, -5.2, 4.1)
      roof.lineTo(-5.1, 3.86)
      roof.lineTo(1.2, 3.86)
      tile.side = THREE.DoubleSide
      for (const [u, W] of s.n
        ? [[0, L]]
        : [
            [-9.4, 8.6],
            [9.4, 8.6],
          ]) {
        const m = put(
          new THREE.ExtrudeGeometry(roof, { depth: W + 1.2, bevelEnabled: false, curveSegments: 10 }),
          tile,
          u + (W + 1.2) / 2,
          0,
          0,
          p,
        )
        m.rotation.y = -Math.PI / 2
        m.scale.x = 1
        cyl(0.18, 0.18, W + 1.7, red, u, 5.5, -2, 8, p).rotation.z = Math.PI / 2
        box(W + 0.4, 0.26, 0.26, red, u, 3.76, 0.4, p)
        for (const q of s.n ? [-0.5, 0, 0.5] : [-0.5, 0.5]) cyl(0.16, 0.19, 3, red, u + q * (W - 0.5), 2.4, 0.1, 10, p)
        if (!s.n) {
          const l = new THREE.Group()
          const k = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), glow('#fff0d0', 1))
          k.scale.y = 1.25
          l.add(k)
          cyl(0.28, 0.28, 0.12, red, 0, 0.6, 0, 12, l)
          l.position.set(u, 3, 0.5)
          p.add(l)
          live(t => (l.rotation.z = Math.sin(t * 0.9 + u) * 0.07))
        }
      }
    }
    const flat = (c, k = 1) => new THREE.MeshBasicMaterial({ color: hot(c, k), fog: false })
    disc(23, flat('#ff5b41', 1), 0, 27, -118)
    g.add(
      ridge(3, 260, 12, 27, '#e5a9b4', -110, 12),
      ridge(9, 240, 7, 19, '#b98fb4', -90, 12),
      ridge(17, 220, 3, 12, '#7f7ba8', -70, 13),
    )
    // The waterfall falls between two cliffs, left of the sun.
    const cliff = toon('#5f7f78')
    for (const [x, w, h] of [
      [-33, 13, 34],
      [-14.5, 8, 27],
    ]) {
      const m = put(new THREE.CylinderGeometry(w * 0.5, w * 0.72, h, 7), cliff, x, h / 2 - 2, -52)
      m.rotation.y = x
      const top = put(new THREE.CylinderGeometry(w * 0.54, w * 0.52, 1.8, 7), toon('#7fa86a'), x, h - 2, -52)
      top.rotation.y = x
    }
    put(
      new THREE.PlaneGeometry(9.5, 31),
      new THREE.ShaderMaterial({
        uniforms: { t: clockU },
        transparent: true,
        fog: false,
        vertexShader: VUV,
        fragmentShader: `varying vec2 vUv;uniform float t;${NOISE}void main(){float f=fbm(vec2(vUv.x*9.,vUv.y*2.2+t*1.7));vec3 c=mix(vec3(.62,.79,.93),vec3(1.),smoothstep(.4,.62,f));gl_FragColor=vec4(c,smoothstep(0.,.1,vUv.y));}`,
      }),
      -23,
      13,
      -51,
    )

    for (let k = 0; k < 4; k++) {
      const m = ball(
        2.6 + seeded(k) * 1.6,
        new THREE.MeshBasicMaterial({
          color: '#fff6ee',
          transparent: true,
          opacity: 0.5,
          fog: false,
          depthWrite: false,
        }),
        -27.5 + k * 3,
        0.5,
        -48,
      )
      live(t => m.scale.setScalar(1 + Math.sin(t * 0.9 + k * 2) * 0.08))
    }
    for (const x of [-5, 5]) cyl(0.55, 0.7, 12, red, 3 + x, 5.6, -27, 14)
    box(15, 0.85, 1.3, toon('#4a2f3a'), 3, 12, -27)
    box(16.4, 0.4, 1.7, red, 3, 12.7, -27)
    box(11.6, 0.65, 0.8, red, 3, 9.7, -27)
    for (const q of [-1, 1]) {
      const x = q * 17.4
      const z = -14.5
      const trunk = cyl(0.45, 0.8, 7, toon('#6a4438'), x, 3.4, z, 8)
      trunk.rotation.z = q * -0.12
      for (const [a, b, c, r] of [
        [0, 8.6, 0, 2.7],
        [-2.4, 7.6, 0.4, 2],
        [2.4, 7.8, -0.3, 2.1],
      ]) {
        const m = ball(r, toon('#f7a8c2'), x + a, b, z + c)
        m.scale.y = 0.78
        live(t => (m.position.y = b + Math.sin(t * 0.8 + a) * 0.08))
      }
    }
    // Cranes cross the sun, a golden carp leaps up the waterfall, and a paper dragon rides the wind.
    const white = toon('#fff8f0', { side: THREE.DoubleSide, fog: false })
    const cranes = Array.from({ length: 6 }, () => {
      const b = new THREE.Group()
      ball(0.45, white, 0, 0, 0, b).scale.set(2.3, 0.7, 0.7)
      const w = [-1, 1].map(() => put(new THREE.PlaneGeometry(1.3, 3.4).translate(0, 1.7, 0), white, 0, 0, 0, b))
      g.add(b)
      return { b, w }
    })
    const carp = new THREE.Group()
    const gold = toon('#ff8a3c', { fog: false })
    ball(1.5, gold, 0, 0, 0, carp).scale.set(1.75, 0.85, 0.7)
    const tail = put(new THREE.ConeGeometry(1.2, 2.2, 4), toon('#fff0dc', { fog: false }), -3.2, 0, 0, carp)
    tail.rotation.z = -Math.PI / 2
    tail.scale.z = 0.3
    ball(0.2, new THREE.MeshBasicMaterial({ color: '#1a1022' }), 1.7, 0.25, 0.85, carp)
    g.add(carp)
    const paper = Array.from({ length: 15 }, (_, i) => {
      const m = i
        ? put(
            new THREE.CylinderGeometry(1.15 - i * 0.055, 1.2 - i * 0.055, 1.25, 12),
            i % 2 ? toon('#c8432e', { fog: false }) : toon('#f2c14e', { fog: false }),
          )
        : ball(1.6, toon('#c8432e', { fog: false }), 0, 0, 0)
      if (i) m.rotation.z = Math.PI / 2
      else
        for (const q of [-1, 1]) {
          ball(0.42, glow('#fff6d8', 1), 0.7, 0.55, q * 0.75 + 0.5, m)
          const h = put(new THREE.ConeGeometry(0.25, 1.5, 6), toon('#f2c14e', { fog: false }), -0.5, 1.7, q * 0.6, m)
          h.rotation.z = 0.5
        }
      return m
    })
    events(
      [
        5.5,
        (k, t) =>
          cranes.forEach(({ b, w }, i) => {
            b.visible = k != null
            if (k == null) return
            b.position.set(-34 + k * 70 - Math.abs(i - 2.5) * 3.4, 21 + k * 5 + (i - 2.5) * 1.5, -62)
            w.forEach((f, q) => (f.rotation.x = (q ? 1 : -1) * (1.15 + Math.sin(t * 6 + i * 0.5) * 0.55)))
          }),
      ],
      [
        2.8,
        k => {
          carp.visible = k != null
          if (k == null) return
          carp.position.set(-29 + k * 13, -2 + Math.sin(k * Math.PI) * 19, -44)
          carp.rotation.z = Math.cos(k * Math.PI) * 1.25
        },
      ],
      [
        6,
        (k, t) =>
          paper.forEach((m, i) => {
            m.visible = k != null
            if (k == null) return
            const u = k * 78 - 38 - i * 1.15
            const y = q => 14.5 + Math.sin(q * 0.24 + t * 1.6) * 2.1
            m.position.set(u, y(u), -31 + Math.sin(u * 0.2) * 1.5)
            m.rotation.z = Math.atan2(y(u + 0.5) - y(u - 0.5), 1) + (i ? Math.PI / 2 : 0)
          }),
      ],
    )
    return { seats, sign: [4, 2.4, -12.9], low: true }
  },

  /** The pattern of the ring floor. */
  ring(c, w, h) {
    c.fillStyle = '#c9c48f'
    c.fillRect(0, 0, w, h)
    const W = w / 6
    const H = h / 2
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 2; j++) {
        c.fillStyle = (i + j) % 2 ? '#cdc896' : '#bfba86'
        c.fillRect(i * W, j * H, W, H)
        c.fillStyle = '#5f7a5a'
        c.fillRect(i * W, j * H, W, 9)
        c.fillRect(i * W, (j + 1) * H - 9, W, 9)
        c.fillStyle = '#0000000c'
        for (let k = 0; k < 14; k++) c.fillRect(i * W, j * H + 14 + (k * (H - 28)) / 14, W, 3)
      }
  },
}
