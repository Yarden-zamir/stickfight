import { toon, glow } from '../../lib/materials.js'
import { seeded, TAU } from '../../lib/math.js'
import { SIDES3, lava, ridge } from './kit.js'
import * as THREE from '../../vendor/three.js'

/** Fondue Volcano: a slab of rock in a sea of lava, seats on basalt columns, and two stone mice that never stop pouring. */
export const volcano = {
  name: 'Fondue Volcano',
  sky: ['#150303', '#6a1507', '#ff7a1a'],
  ground: '#3a2420',
  spot: '#ff7a10',
  kind: 'cracks',
  fog: '#5e1608',
  sun: '#ffa060',
  fill: '#ff3a10',
  own: true,

  build({ put, cyl, ball, live, side, seat, events, g, groundMat }) {
    const seats = []
    const basalt = ['#33242a', '#2b1e23', '#3c2a2f'].map(c => toon(c))
    const black = toon('#281a1d')
    const slab = put(new THREE.CylinderGeometry(20, 17.5, 3, 11), [toon('#2b191a'), groundMat, black], 0, -1.5, 5.4)
    slab.scale.set(0.76, 1, 0.72)
    slab.rotation.y = 0
    slab.receiveShadow = true
    const seaMat = lava(0.8, 34, 34, 0.35)
    const sea = put(new THREE.PlaneGeometry(220, 220), seaMat, 0, -1.7, -30)
    sea.rotation.x = -Math.PI / 2
    for (const s of SIDES3) {
      const p = side(s)
      const n = s.n ? 6 : 12
      for (let i = 0; i < n; i++)
        for (let row = 0; row < 3; row++) {
          if (row === 1 && i === n - 1) continue
          const u = (i - (n - 1) / 2) * 2.08 + (row === 1 ? 1.04 : 0)
          const k = seeded(i * 3 + row * 7 + s.n * 31)
          const y = [0.45 + k * 0.75, 1.7 + k * 0.8, 3.5 + k * 2.4][row]
          const d = [0.6, 2.4, 4.2][row]
          const c = cyl(1.17, 1.17, y + 4, basalt[(i + row + s.n) % 3], u, y / 2 - 2, -d, 6, p)
          c.rotation.y = Math.PI / 6
          if (row < 2) seats.push(seat(s, u, y, d, row))
        }
    }
    const stoneEyes = []
    const stone = toon('#5c4243')
    const pour = lava(1.05, 3, 5, 1.1)
    for (const q of [-1, 1]) {
      const m = new THREE.Group()
      ball(7, stone, 0, 0, 0, m).scale.set(1.08, 1, 0.9)
      for (const e of [-1, 1]) {
        ball(3.7, stone, e * 6, 6, -1, m).scale.z = 0.5
        ball(2.4, toon('#432e31'), e * 6, 6, 0.7, m).scale.z = 0.3
        const o = ball(1, glow('#ff8a2a', 1.7), e * 2.7, 1.7, 5.7, m)
        o.scale.set(1, 0.75, 0.6)
        stoneEyes.push(o)
      }
      const mouth = ball(2.2, glow('#ffa040', 1.6), 0, -2.6, 5.4, m)
      mouth.scale.set(1.15, 0.75, 0.6)
      m.position.set(q * 20, 13, -40)
      m.rotation.y = q * -0.34
      g.add(m)
      const f = put(new THREE.PlaneGeometry(4, 13), pour, q * 20 - q * 2.1, 4, -33.9)
      f.rotation.y = q * -0.34
    }
    put(
      new THREE.CylinderGeometry(8, 44, 40, 15, 1),
      new THREE.MeshBasicMaterial({ color: '#571d10', fog: false }),
      0,
      16,
      -96,
    )

    put(new THREE.CylinderGeometry(8.2, 9.6, 3, 15), glow('#ff8a1a', 2.6), 0, 35.6, -96)

    for (const [x, w, r] of [
      [-5, 3.4, 0.2],
      [4.5, 2.6, -0.14],
      [0, 2, 0.02],
    ]) {
      const m = put(new THREE.PlaneGeometry(w, 52), lava(1.1, 2, 13, 0.5), x * 1.7, 11.4, -64.4)
      m.rotation.set(-0.73, 0, r)
    }
    g.add(ridge(5, 230, 5, 17, '#4a150c', -128, 15, 1))
    const smoke = new THREE.MeshBasicMaterial({
      color: '#2b0f0c',
      transparent: true,
      opacity: 0.55,
      fog: false,
      depthWrite: false,
    })
    for (let k = 0; k < 5; k++) {
      const m = ball(7 + k * 2, smoke, 0, 0, -98)
      live(t => {
        const a = (t * 0.035 + k / 5) % 1
        m.position.set(a * 26 + Math.sin(k) * 3, 38 + a * 34, -98)
        m.scale.setScalar(0.5 + a)
      })
    }
    live((t, st) => {
      seaMat.uniforms.k.value = 0.72 + st.heat * 0.14 + st.cheer * 0.1
      pour.uniforms.k.value = 1 + st.heat * 0.15
    })

    // The mountain spits, something large and friendly jumps out of the lava, and the statues blink.
    const blobs = Array.from({ length: 20 }, (_, i) => {
      const m = put(new THREE.SphereGeometry(1, 10, 8), glow(i % 3 ? '#ff8a1a' : '#ffd060', 2))
      m.userData = {
        a: (seeded(i) - 0.5) * 34,
        h: 20 + seeded(i + 9) * 18,
        d: seeded(i + 5) * 0.45,
        s: 0.7 + seeded(i + 3) * 1.3,
      }
      return m
    })
    const whale = new THREE.Group()
    const hide = toon('#8a4a3c', { fog: false })
    const hotU = glow('#ff8a2a', 1.7)
    ball(3.2, hide, 0, 0, 0, whale).scale.set(1.75, 0.95, 0.95)
    ball(2.6, hotU, 0.3, -0.75, 0.25, whale).scale.set(1.7, 0.8, 0.9)
    for (const q of [-1, 1]) {
      const f = put(new THREE.ConeGeometry(1.2, 3, 5), hide, -6.6, 0.7, q * 1.2, whale)
      f.rotation.set(q * 1, 0, 1.4)
      f.scale.z = 0.4
    }
    ball(0.34, glow('#fff0c0', 1.2), 3.7, 0.7, 2.05, whale)
    for (let i = 0; i < 3; i++) ball(0.35, hotU, 1 - i * 1.7, 2.75 - i * 0.12, 0.9, whale)
    g.add(whale)
    const drops = Array.from({ length: 12 }, () => put(new THREE.SphereGeometry(0.4, 8, 6), glow('#ff9a30', 2)))
    const jetMat = lava(1.25, 3, 2, 2.6)
    const jets = [-19, 18, -24, 24].map((x, i) =>
      put(new THREE.CylinderGeometry(0.75, 1.5, 1, 14, 1, true), jetMat, x, 0, -19 - i * 3),
    ) // geysers out of the lava, left and right of the seats
    events(
      [
        4.6,
        k =>
          blobs.forEach(m => {
            const u = m.userData
            const q = k == null ? -1 : (k - u.d) / 0.55
            m.visible = q > 0 && q < 1
            if (m.visible) {
              m.position.set(u.a * q, 37 + Math.sin(q * Math.PI * 0.92) * u.h - q * q * 14, -94)
              m.scale.setScalar(u.s * (1.2 - q * 0.6))
            }
          }),
      ],
      [
        3.4,
        k => {
          whale.visible = k != null
          if (k != null) {
            whale.position.set(-15 + k * 30, -5 + Math.sin(k * Math.PI) * 18.5, -25)
            whale.rotation.z = Math.cos(k * Math.PI) * 0.95
          }
          drops.forEach((d, i) => {
            const q = k == null ? -1 : (k - 0.12 - (i % 4) * 0.03) / 0.5
            d.visible = q > 0 && q < 1
            if (d.visible)
              d.position.set(
                -13 + (seeded(i) - 0.35) * 11 * q,
                -2 + Math.sin(q * Math.PI) * (6 + seeded(i + 4) * 8),
                -23.5,
              )
          })
        },
      ],
      [
        3.6,
        k => {
          jets.forEach((j, i) => {
            const q = k == null ? -1 : (k - i * 0.16) / 0.52
            j.visible = q > 0 && q < 1
            if (!j.visible) return
            const h = Math.sin(q * Math.PI) * [11, 14, 9, 12][i]
            j.scale.set(1, h, 1)
            j.position.y = h / 2 - 2
          })
          stoneEyes.forEach(e => {
            e.scale.y = k == null ? 0.75 : 0.75 * Math.max(0.06, Math.min(1, Math.abs(Math.cos(k * Math.PI * 3)) * 1.6))
          })
        },
      ],
    )
    return { seats, sign: [4.2, 5.4, -14.4] }
  },

  /** The pattern of the ring floor. */
  ring(c, w, h) {
    c.fillStyle = '#33211f'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#ff7a1a66'
    c.lineWidth = 9
    c.beginPath()
    c.arc(w / 2, h / 2, h * 0.42, 0, TAU)
    c.stroke()
    c.beginPath()
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * TAU * 2 + Math.PI / 2
      c[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * h * 0.42, h / 2 - Math.sin(a) * h * 0.42)
    }
    c.stroke()
    c.fillStyle = '#3d2926'
    for (const x of [0, w - 150]) c.fillRect(x, 0, 150, h)
  },
}
