import { toon, glow } from '../../lib/materials.js'
import { seeded, V3 } from '../../lib/math.js'
import { SIDES3, canvas, sign } from './kit.js'
import * as THREE from '../../vendor/three.js'

/** Mouse Hole: inside the wall of a house. The mice sit on books, and the cat has found the way in. */
export const mouseHole = {
  name: 'Mouse Hole',
  sky: ['#0d2226', '#17383b', '#24504f'],
  ground: '#8a6242',
  spot: '#694730',
  kind: 'planks',
  fog: '#1d4446',
  sun: '#ffe2b0',
  fill: '#2f8f8a',
  indoor: true,

  build({ put, box, cyl, ball, live, side, seat, events, g }) {
    const seats = []
    const covers = ['#a34f47', '#3e6b88', '#b98a3e', '#6b5a88', '#4f7f5f'].map(c => toon(c))
    const page = toon('#e9dcc0')
    const book = (p, u, y, d, w, h, deep, c, tilt) => {
      const b = new THREE.Group()
      box(w, h * 0.16, deep, c, 0, h * 0.08, 0, b)
      box(w, h * 0.16, deep, c, 0, h * 0.92, 0, b)
      box(w * 0.05 + 0.1, h, deep, c, -w / 2 + 0.1, h / 2, 0, b)
      box(w - 0.35, h * 0.7, deep - 0.3, page, 0.05, h / 2, 0, b)
      b.position.set(u, y, -d)
      b.rotation.y = tilt
      p.add(b)
    }
    for (const s of SIDES3) {
      const p = side(s)
      const n = s.n ? 3 : 6
      const w = 4.1
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) * (s.n ? 4.2 : 4.3)
        const h = [0.62, 0.8, 0.55][(i + s.n) % 3]
        const two = (i + s.n) % 2
        book(p, u, 0, 1, w, h, 2.7, covers[(i + s.n * 2) % 5], (seeded(i + s.n * 9) - 0.5) * 0.12)
        let top = h
        if (two) {
          book(p, u, h, 1.1, w - 0.4, 0.55, 2.4, covers[(i + 3) % 5], (seeded(i + 4) - 0.5) * 0.2)
          top += 0.55
        }
        for (const q of [-1, 1]) seats.push(seat(s, u + q * 0.98, top, 0.75, 0))
        const tall = 1.75 + ((i + s.n) % 2 ? 0 : 0.5)
        book(p, u, 0, 3.6, w, tall * 0.52, 2.4, covers[(i + 1 + s.n) % 5], 0)
        book(p, u, tall * 0.52, 3.6, w - 0.3, tall * 0.48, 2.3, covers[(i + 4) % 5], (seeded(i + 7) - 0.5) * 0.12)
        if (i % 2 === 0 || s.n) for (const q of [-1, 1]) seats.push(seat(s, u + q * 0.95, tall, 3.3, 1))
      }
    }
    // The wall, the hole, and who looks through it.
    const wall = new THREE.Shape()
    wall.moveTo(-75, -2)
    wall.lineTo(75, -2)
    wall.lineTo(75, 46)
    wall.lineTo(-75, 46)
    const h = new THREE.Path()
    h.moveTo(-8.6, -2)
    h.lineTo(-8.6, 6.4)
    h.absarc(0, 6.4, 8.6, Math.PI, 0, true)
    h.lineTo(8.6, -2)
    wall.holes.push(h)
    const wm = canvas(
      256,
      256,
      c => {
        c.fillStyle = '#2f6669'
        c.fillRect(0, 0, 256, 256)
        c.fillStyle = '#28595c'
        for (let i = 0; i < 4; i++) c.fillRect(i * 64, 0, 5, 256)
      },
      [0.09, 0.06],
    )
    put(
      new THREE.ExtrudeGeometry(wall, { depth: 2.4, bevelEnabled: false, curveSegments: 40 }),
      toon('#fff', { map: wm }),
      0,
      0,
      -20.4,
    )
    put(new THREE.TorusGeometry(8.9, 0.55, 10, 40, Math.PI), toon('#1c3f42'), 0, 6.4, -17.8)
    for (const q of [-1, 1]) cyl(0.55, 0.55, 8.4, toon('#1c3f42'), q * 8.9, 2.2, -17.8, 10)
    put(new THREE.PlaneGeometry(60, 50), new THREE.MeshBasicMaterial({ color: '#ffc877', fog: false }), 0, 12, -52)
    const cat = new THREE.Group()
    const fur = toon('#40304a')
    const eye = glow('#f1e85a', 1.15)
    const black = new THREE.MeshBasicMaterial({ color: '#0d0812', fog: false })
    const head = ball(8.4, fur, 0, 0, 0, cat)
    head.scale.set(1.12, 0.95, 0.9)
    for (const q of [-1, 1]) {
      const e = put(new THREE.ConeGeometry(3, 5.4, 4), fur, q * 5.6, 7.8, -0.4, cat)
      e.rotation.set(0, Math.PI / 4, q * -0.32)
    }
    const eyes = [-1, 1].map(q => {
      const e = new THREE.Group()
      const b = new THREE.Mesh(new THREE.SphereGeometry(2.05, 26, 18), eye)
      const p = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), black)
      b.scale.set(1, 1, 0.5)
      p.position.z = 0.82
      p.scale.set(0.42, 1.55, 0.3)
      e.add(b, p)
      e.position.set(q * 3.35, 1.3, 6.7)
      e.rotation.y = q * 0.28
      cat.add(e)
      return { e, p }
    })
    const nose = ball(0.8, toon('#d98a95'), 0, -1.7, 7.75, cat)
    nose.scale.set(1.2, 0.75, 0.7)
    for (const q of [-1, 1]) {
      const m = ball(1.7, toon('#574562'), q * 1.35, -3, 6.9, cat)
      m.scale.set(1.1, 0.85, 0.7)
      for (let k = 0; k < 3; k++) {
        const w = cyl(0.05, 0.02, 6.4, toon('#cfc3d6'), q * 5.4, -2.5 + k * 0.7, 7.2, 5, cat)
        w.rotation.z = Math.PI / 2 + q * (0.16 - k * 0.16)
      }
    }
    cat.position.set(0, 6.6, -29)
    g.add(cat)
    const paws = [-1, 1].map(q => {
      const p = new THREE.Group()
      const b = ball(2.1, fur, 0, 0, 0, p)
      b.scale.set(1.05, 0.8, 1.3)
      for (const k of [-1, 0, 1]) {
        const t = ball(0.72, fur, k * 1.15, -0.35, 2.2, p)
        t.scale.y = 0.9
      }
      p.position.set(q * 6, 4.6, -17.5)
      g.add(p)
      return p
    })
    // It follows the fight, narrows its eyes when nothing happens, and stares wide at every big hit.
    let wide = 0
    let look = 0
    let nap = 0
    let toy = null
    live((t, st, dt) => {
      wide += ((st.cheer > 0.75 ? 1 : 0) - wide) * Math.min(1, dt * 5)
      look += ((toy ?? st.focus) - look) * Math.min(1, dt * (toy == null ? 3 : 7))
      const blink = Math.max(0.05, (Math.sin(t * 0.7) > 0.985 ? 0.08 : 0.72 + wide * 0.28) - nap * (1 - wide) * 0.9)
      cat.position.x = look * 0.16 + Math.sin(t * 0.4) * 0.25
      cat.position.y = 6.6 + Math.sin(t * 0.8) * 0.16
      cat.rotation.z = Math.sin(t * 0.33) * 0.035
      for (const { e, p } of eyes) {
        e.scale.y = blink
        p.position.x = Math.max(-0.75, Math.min(0.75, look * 0.11))
        p.scale.x = 0.34 + wide * 0.62
      }
      paws.forEach(
        (p, k) =>
          (p.position.y = 4.6 + Math.max(0, Math.sin(t * 5 + k * 2.4)) * (Math.sin(t * 0.37 + k * 2) > 0.8 ? 0.5 : 0)),
      )
    })
    // A ball of yarn bounces past and the cat cannot look away, it falls asleep, or a paw comes in to feel around.
    const yarn = new THREE.Group()
    const wool = toon('#d9566f')
    ball(1.25, wool, 0, 0, 0, yarn)
    for (let k = 0; k < 4; k++) {
      const l = put(new THREE.TorusGeometry(1.24, 0.07, 6, 26), toon('#b03d56'), 0, 0, 0, yarn)
      l.rotation.set(k * 0.8, k * 1.1, 0)
    }
    g.add(yarn)
    const zz = [0, 1, 2].map(k => {
      const z = sign('Z', '#6b5a88', 5.5, 1.6)
      g.add(z)
      return z
    })
    const home = V3(6, 4.6, -17.5)
    events(
      [
        4.6,
        k => {
          yarn.visible = k != null
          toy = null
          if (k == null) return
          const x = -19 + k * 38
          toy = x * 0.75
          yarn.position.set(x, 3.4 + Math.abs(Math.sin(k * Math.PI * 5)) * 4.2, -15.2)
          yarn.rotation.z = -x / 1.25
        },
      ],
      [
        6,
        (k, t, st) => {
          const d = k == null ? 0 : Math.min(1, k * 5, (1 - k) * 8)
          nap = d
          zz.forEach((z, i) => {
            const a = ((k ?? 0) * 3.2 + i / 3) % 1
            z.visible = d > 0.8 && st.cheer < 0.75
            z.position.set(6.6 + a * 3, 11 + a * 6, -17.3)
            z.scale.setScalar(0.5 + a * 0.7)
            z.material.opacity = Math.sin(a * Math.PI)
          })
        },
      ],
      [
        4.2,
        k => {
          const p = paws[1]
          if (k == null) {
            p.position.copy(home)
            p.rotation.set(0, 0, 0)
            return
          }
          const d = Math.min(1, k * 3.4, (1 - k) * 3.4)
          const e = d * d * (3 - 2 * d)
          const tap = k > 0.35 && k < 0.65 ? Math.abs(Math.sin((k - 0.35) * 31)) * 0.8 : 0
          p.position.set(6 - e * 1.6, 4.6 + e * 2.3 - tap, -17.5 + e * 3.6)
          p.rotation.x = e * 0.35
        },
      ],
    )
    const wire = toon('#132c2e')
    const bulb = glow('#ffd58a', 1.5)
    for (let k = 0; k < 11; k++) {
      const x = (k - 5) * 5.4
      const y = 17.4 + Math.abs(((k + 1) % 4) - 2) * -0.9
      cyl(0.24, 0.16, 0.3, wire, x, y + 0.5, -16.6, 8)
      const b = ball(0.42, bulb, x, y, -16.6)
      live(t => (b.position.x = x + Math.sin(t * 0.8 + k) * 0.08))
    }
    const reel = (x, z, c) => {
      cyl(1.5, 1.5, 2.2, toon(c), x, 1.5, z, 24)
      for (const y of [0.2, 2.8]) cyl(2, 2, 0.4, toon('#c99a62'), x, y, z, 24)
    }
    reel(-14.6, -12.4, '#c4566a')
    reel(14.8, -12.6, '#3f7fa0')
    return { seats, sign: [5.6, 4.2, -13.8] }
  },

  /** The pattern of the ring floor. */
  ring(c, w, h) {
    c.fillStyle = '#8e4a44'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#e2c79a'
    for (const x of [26, w - 46]) c.fillRect(x, 0, 20, h)
    c.fillStyle = '#3f6a78'
    for (const x of [80, w - 130]) c.fillRect(x, 0, 50, h)
    c.fillStyle = '#a45c50'
    for (let i = 0; i < 5; i++) {
      const x = w / 2 + (i - 2) * 190
      c.beginPath()
      c.moveTo(x, 60)
      c.lineTo(x + 86, h / 2)
      c.lineTo(x, h - 60)
      c.lineTo(x - 86, h / 2)
      c.fill()
    }
  },
}
