import { toon, glow, wheel, rockGeo } from '../../lib/materials.js'
import { hot, seeded, TAU } from '../../lib/math.js'
import { SIDES3, canvas } from './kit.js'
import * as THREE from '../../vendor/three.js'

/** Cheese Moon: seats that float, glass helmets and the Earth coming up. */
export const moon = {
  name: 'Cheese Moon',
  sky: ['#020208', '#110d30', '#2f2872'],
  ground: '#cfae52',
  spot: '#a88632',
  kind: 'craters',
  fog: '#1a1440',
  sun: '#fff6d8',
  fill: '#5b4bff',
  stars: 1,

  build({ put, box, cyl, ball, live, side, seat, events, mouse, g }) {
    const seats = []
    const rock = toon('#c49a3a')
    const under = toon('#8a6826')
    const pit = toon('#a07a28')
    for (const s of SIDES3) {
      const p = side(s)
      for (const [u, y, r, n] of s.n
        ? [
            [-3.6, 1.1, 2.7, 3],
            [3.2, 2.2, 2.5, 3],
          ]
        : [
            [-9.8, 1.5, 2.8, 3],
            [-3.3, 0.8, 2.9, 3],
            [3.3, 2.2, 2.8, 3],
            [9.8, 1.1, 2.9, 3],
          ]) {
        const isle = { dy: 0 }
        const b = new THREE.Group()
        cyl(r, r * 0.86, 0.7, rock, 0, -0.35, 0, 11, b)
        const c = cyl(r * 0.86, r * 0.22, 1.9, under, 0, -1.6, 0, 9, b)
        c.rotation.y = 1
        for (const [a, d, q] of [
          [0.4, 0.7, 0.3],
          [2.4, 0.8, 0.24],
          [4.4, 0.62, 0.34],
        ]) {
          const h = put(new THREE.CircleGeometry(q, 18), pit, Math.cos(a) * r * d, 0.012, Math.sin(a) * r * d, b)
          h.rotation.x = -Math.PI / 2
        }
        b.position.set(u, y, -1.6)
        p.add(b)
        live(t => {
          isle.dy = Math.sin(t * 0.7 + u + s.n) * 0.16
          b.position.y = y + isle.dy
          b.rotation.z = Math.sin(t * 0.5 + u) * 0.012
        })
        for (let i = 0; i < n; i++) seats.push(seat(s, u + (i - 1) * 1.62, y, i === 1 ? 0.35 : 0.85, 0, { isle }))
        seats.push(seat(s, u + 0.75, y, 2.75, 1, { isle, small: true }))
      }
    }
    const earth = new THREE.Group()
    ball(30, toon('#3f86f0', { emissive: '#123a86', fog: false }), 0, 0, 0, earth)
    const land = toon('#74d08a', { emissive: '#1d5a34', fog: false })
    const cloud = toon('#aebfe6', { emissive: '#2a3a66', fog: false })

    for (let k = 0; k < 11; k++) {
      const a = seeded(k) * TAU
      const b = (seeded(k + 20) - 0.35) * 1.7
      const m = ball(
        5 + seeded(k + 40) * 5,
        land,
        Math.cos(a) * Math.cos(b) * 27.4,
        Math.sin(b) * 27.4,
        Math.sin(a) * Math.cos(b) * 27.4,
        earth,
      )
      m.lookAt(0, 0, 0)
      m.scale.z = 0.42
    }
    for (let k = 0; k < 9; k++) {
      const a = seeded(k + 60) * TAU
      const b = (seeded(k + 80) - 0.3) * 1.4
      const m = ball(
        3 + seeded(k + 90) * 3,
        cloud,
        Math.cos(a) * Math.cos(b) * 30.6,
        Math.sin(b) * 30.6,
        Math.sin(a) * Math.cos(b) * 30.6,
        earth,
      )
      m.lookAt(0, 0, 0)
      m.scale.set(1.6, 0.55, 0.2)
    }
    earth.position.set(9, 9, -112)
    g.add(earth)
    live(t => (earth.rotation.y = t * 0.035))
    put(
      new THREE.CircleGeometry(38, 48),
      new THREE.MeshBasicMaterial({
        color: hot('#5fa0ff', 0.55),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      9,
      9,
      -122,
    )

    for (const [x, z, r] of [
      [-20, -26, 6],
      [17, -32, 8],
      [-2, -42, 9],
    ]) {
      const m = put(new THREE.TorusGeometry(r, r * 0.2, 10, 30), rock, x, 0.1, z)
      m.rotation.x = Math.PI / 2
      m.scale.z = 0.8
    }
    cyl(0.07, 0.07, 5.4, toon('#d8d8e8'), -13.6, 2.7, -12.4, 6)
    const flag = put(
      new THREE.PlaneGeometry(2.6, 1.6, 10, 1),
      toon('#fff', {
        side: THREE.DoubleSide,
        map: canvas(260, 160, c => {
          c.fillStyle = '#d84a5c'
          c.fillRect(0, 0, 260, 160)
          c.fillStyle = '#ffd23f'
          c.beginPath()
          c.moveTo(70, 118)
          c.lineTo(190, 118)
          c.lineTo(190, 78)
          c.lineTo(150, 40)
          c.fill()
        }),
      }),
      -12.3,
      4.6,
      -12.4,
    )
    const at = flag.geometry.attributes.position
    live(t => {
      for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(t * 1.6 + at.getX(i) * 2) * 0.13 * (at.getX(i) + 1.3))
      at.needsUpdate = true
    })
    // The saucer hangs around with its light on and lifts a slice it should not have.
    const u = new THREE.Group()
    const disk = ball(2.6, toon('#aab6d8'), 0, 0, 0, u)
    disk.scale.y = 0.24
    ball(1.2, toon('#7ff0ff', { emissive: '#1c8fa0' }), 0, 0.5, 0, u)
    put(
      new THREE.CylinderGeometry(0.9, 3, 9, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: hot('#8ff7ff', 0.7),
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      0,
      -4.9,
      0,
      u,
    )

    const loot = wheel(1, 0.6, 0.2)
    u.add(loot)
    g.add(u)
    live(t => {
      u.position.set(-9 + Math.sin(t * 0.16) * 7, 11.6 + Math.sin(t * 0.7) * 0.5, -20)
      u.rotation.z = Math.cos(t * 0.5) * 0.08
      loot.position.y = -7.4 + ((t * 0.5) % 1) * 5.4
      loot.rotation.set(t, t * 1.3, 0)
    })
    for (let k = 0; k < 7; k++) {
      const m = put(rockGeo, toon(k % 2 ? '#8f7a3a' : '#565582'))
      const x = (k - 3) * 11
      const y = 15 + seeded(k) * 9
      const z = -34 - seeded(k + 4) * 16
      m.scale.setScalar(1 + seeded(k + 1) * 1.8)
      live(t => {
        m.position.set(x + Math.sin(t * 0.09 + k) * 2, y + Math.sin(t * 0.23 + k * 2) * 0.8, z)
        m.rotation.set(t * 0.1 + k, t * 0.13, 0)
      })
    }

    // Shooting stars, a rocket going home, and an astronaut out for a very long jump.
    const stars = Array.from({ length: 6 }, (_, i) => {
      const m = put(new THREE.CylinderGeometry(0.02, 0.26, 9, 6), glow(i % 2 ? '#bfe4ff' : '#fff2c0', 1.8))
      m.rotation.z = -0.95
      return m
    })
    const rocket = new THREE.Group()
    cyl(1.1, 1.3, 4.6, toon('#f0f0f8', { fog: false }), 0, 0, 0, 18, rocket)
    put(new THREE.ConeGeometry(1.12, 2, 18), toon('#ff5a5a', { fog: false }), 0, 3.3, 0, rocket)
    ball(0.5, toon('#6ad0ff', { fog: false }), 0, 0.8, 1.05, rocket)
    for (let i = 0; i < 3; i++) {
      const f = box(
        0.25,
        1.8,
        1.5,
        toon('#ff5a5a', { fog: false }),
        Math.sin(i * 2.1) * 1.4,
        -1.9,
        Math.cos(i * 2.1) * 1.4,
        rocket,
      )
      f.rotation.y = i * 2.1
    }
    const flame = put(new THREE.ConeGeometry(0.85, 3.4, 12), glow('#ffb040', 2), 0, -4, 0, rocket)
    flame.rotation.x = Math.PI
    g.add(rocket)
    const puffs = Array.from({ length: 9 }, () =>
      put(
        new THREE.SphereGeometry(1.5, 14, 10),
        new THREE.MeshBasicMaterial({
          color: '#cfc9e6',
          transparent: true,
          opacity: 0.5,
          fog: false,
          depthWrite: false,
        }),
      ),
    )
    const walker = mouse('#d8d4e4', 1.7)
    put(
      new THREE.SphereGeometry(0.78, 20, 14),
      new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.22, depthWrite: false }),
      0,
      0.12,
      0,
      walker,
    )

    events(
      [
        3.4,
        k =>
          stars.forEach((m, i) => {
            const q = k == null ? -1 : (k * 1.7 - i * 0.14) / 0.4
            m.visible = q > 0 && q < 1
            if (m.visible) m.position.set(-38 + i * 13 + q * 26, 34 - (i % 3) * 3 - q * 18, -72)
          }),
      ],
      [
        6,
        (k, t) => {
          rocket.visible = k != null
          const y = q => -7 + q * q * 62
          if (k != null) {
            rocket.position.set(-19 + k * 3, y(k), -48)
            rocket.rotation.z = -k * 0.16
            flame.scale.y = 1 + Math.sin(t * 40) * 0.2
          }
          puffs.forEach((p, i) => {
            const q = k == null ? -1 : k - 0.05 - i * 0.055
            p.visible = q > 0
            if (q > 0) {
              p.position.set(-19 + q * 3, y(q) - 5, -48.5)
              p.scale.setScalar(0.5 + (k - q) * 3)
              p.material.opacity = Math.max(0, 0.55 - (k - q) * 0.9)
            }
          })
        },
      ],
      [
        6.4,
        k => {
          walker.visible = k != null
          if (k == null) return
          const x = 27 - k * 54
          walker.position.set(x, 3.4 + Math.abs(Math.sin(k * Math.PI * 3)) * 6, -18)
          walker.rotation.set(0, -0.6, k * TAU)
        },
      ],
    )
    return { seats, sign: [3.6, 4.2, -11.8], glass: true }
  },

  /** The pattern of the ring floor. */
  ring(c, w, h) {
    c.fillStyle = '#bd9c44'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#8f702466'
    c.lineWidth = 12
    for (const r of [0.44, 0.3, 0.14]) {
      c.beginPath()
      c.arc(w / 2, h / 2, h * r, 0, TAU)
      c.stroke()
    }
    c.fillStyle = '#a5853566'
    for (let i = 0; i < 12; i++) {
      c.beginPath()
      c.ellipse(seeded(i + 3) * w, seeded(i + 30) * h, 16 + seeded(i) * 34, 12 + seeded(i) * 24, 0, 0, TAU)
      c.fill()
    }
  },
}
