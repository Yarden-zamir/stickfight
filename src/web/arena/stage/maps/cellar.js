import { toon, glow, wheel } from '../../lib/materials.js'
import { TAU } from '../../lib/math.js'
import { SIDES3, planks } from './kit.js'
import * as THREE from '../../vendor/three.js'

/** Cheese Cellar: a barrel vault, and the crowd lives in the holes of a giant cheese. */
export const cellar = {
  name: 'Cheese Cellar',
  sky: ['#1b0d12', '#40200f', '#7a3f18'],
  ground: '#5d3a22',
  spot: '#3f2614',
  kind: 'planks',
  fog: '#6b3416',
  sun: '#ffd09a',
  fill: '#6a3a6a',
  indoor: true,

  build({ put, box, cyl, disc, ball, live, side, seat, events, mouse, g }) {
    const seats = []
    const rind = toon('#8f4a16')
    const cheese = toon('#b97a2c', { emissive: '#2a1400', emissiveIntensity: 0.4 })
    const dark = new THREE.MeshBasicMaterial({ color: '#3b1a08' })
    for (const s of SIDES3) {
      const p = side(s)
      const W = s.L / 2 + (s.n ? 0.9 : 1.2)
      const H = s.n ? 4.3 : 5.1
      const shape = new THREE.Shape()
      const wave = u => H + Math.sin(u * 0.55 + s.n * 2) * 0.28
      shape.moveTo(-W, -0.4)
      shape.lineTo(W, -0.4)
      for (let i = 0; i <= 24; i++) {
        const u = W - (i / 24) * W * 2
        shape.lineTo(u, wave(u))
      }
      const hole = (u, y, r) => {
        const h = new THREE.Path()
        h.absellipse(u, y, r, r * 1.02, 0, TAU, true)
        shape.holes.push(h)
      }
      for (const [row, y, n] of s.n
        ? [
            [0, 1.12, 5],
            [1, 3.05, 4],
          ]
        : [
            [0, 1.15, 10],
            [1, 3.35, 9],
          ])
        for (let i = 0; i < n; i++) {
          const u = (i - (n - 1) / 2) * (s.n ? 2.35 : 2.5)
          hole(u, y, 0.98)
          seats.push(seat(s, u, y - 0.42, 0.5, row))
        }
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 1.5,
        bevelEnabled: true,
        bevelSize: 0.07,
        bevelThickness: 0.07,
        bevelSegments: 2,
        curveSegments: 26,
      })
      const m = put(geo, cheese, 0, 0, -1.6, p)
      m.receiveShadow = true
      const back = new THREE.Shape()
      back.moveTo(-W - 0.25, -0.4)
      back.lineTo(W + 0.25, -0.4)
      for (let i = 0; i <= 24; i++) {
        const u = W - (i / 24) * W * 2
        back.lineTo(u * 1.02, wave(u) + 0.42)
      }
      put(new THREE.ExtrudeGeometry(back, { depth: 0.5, bevelEnabled: false }), rind, 0, 0, -2.35, p)
      put(new THREE.PlaneGeometry(W * 2 - 0.3, H - 0.3), dark, 0, H / 2 - 0.1, -1.7, p)
    }
    const wood = toon('#fff', { map: planks('#7a4722', '#4a2811', 14, 5), side: THREE.BackSide })
    const rib = toon('#3a1f10')
    const vault = put(new THREE.CylinderGeometry(19, 19, 46, 40, 1, true, -Math.PI / 2, Math.PI), wood, 0, -2, -34)
    vault.rotation.x = -Math.PI / 2
    vault.rotation.y = 0
    for (let k = 0; k < 5; k++) {
      const a = put(new THREE.TorusGeometry(18.6, 0.7, 8, 40, Math.PI), rib, 0, -2, -13 - k * 9)
      a.scale.z = 1.3
    }
    const end = disc(19, toon('#fff', { map: planks('#5a3216', '#37200f', 4, 4) }), 0, -2, -56)
    end.scale.y = 1.05
    disc(7.4, rib, 0, 8.5, -55.8)
    disc(6.6, glow('#ffcf7a', 1.25), 0, 8.5, -55.6)
    box(0.7, 13, 0.3, rib, 0, 8.5, -55.4)
    box(13, 0.7, 0.3, rib, 0, 8.5, -55.4)
    for (const q of [-1, 1])
      for (let k = 0; k < 5; k++)
        for (let y = 0; y < 2; y++) {
          const w = wheel(2.1, 1.5, 1, (k + y) % 2 ? '#d98a2c' : '#c9742a')
          w.position.set(q * (13.6 - y * 0.6), 2.4 + y * 4.6, -17 - k * 7.6)
          w.rotation.y = q * -0.95
          g.add(w)
        }
    for (const q of [-1, 1]) box(0.5, 0.5, 40, rib, q * 14.6, 4.7, -34)
    for (const [x, z, l] of [
      [-7, -14, 5],
      [6.5, -14, 4.2],
      [0, -23, 5.6],
      [-6, -32, 6],
      [6, -41, 6],
    ]) {
      const p = new THREE.Group()
      cyl(0.04, 0.04, l, rib, 0, -l / 2, 0, 5, p)
      cyl(0.55, 0.75, 1.2, glow('#ffb650', 1.9), 0, -l - 0.5, 0, 10, p)
      put(new THREE.ConeGeometry(0.95, 0.6, 10), rib, 0, -l + 0.3, 0, p)
      p.position.set(x, 15.6 - Math.abs(x) * 0.16, z)
      g.add(p)
      live(t => (p.rotation.z = Math.sin(t * 0.8 + x) * 0.05))
    }
    // A wheel gets loose and rolls along the top, a daredevil swings through the vault, a spider drops in to look.
    const loose = wheel(1.5, 0.9)
    g.add(loose)
    const hero = mouse('#d8c0ae', 1.5)
    put(new THREE.PlaneGeometry(1.5, 1.5), toon('#c8432e', { side: THREE.DoubleSide }), 0, 0, -0.6, hero)
    const rope = cyl(0.05, 0.05, 10, rib, 0, 0, 0, 5)

    const spider = new THREE.Group()
    ball(0.75, toon('#3a2a44'), 0, 0, 0, spider)
    for (const q of [-1, 1]) {
      ball(0.2, glow('#fff6e0', 1), q * 0.27, 0.05, 0.62, spider)
      ball(0.09, dark, q * 0.27, 0.03, 0.8, spider)
      for (let i = 0; i < 4; i++) {
        const l = cyl(0.05, 0.04, 1.3, rib, q * 0.95, 0.15 + (i - 1.5) * 0.2, 0, 5, spider)
        l.rotation.z = q * (1 + (i - 1.5) * 0.35)
      }
    }
    cyl(0.02, 0.02, 12, rib, 0, 6.6, 0, 4, spider)

    g.add(spider)
    events(
      [
        5,
        k => {
          loose.visible = k != null
          if (k == null) return
          const x = -17 + k * 34
          loose.position.set(x, 6.9 + Math.sin(x * 0.55) * 0.28 + Math.abs(Math.sin(k * 23)) * 0.22, -11.2)
          loose.rotation.z = -x / 1.5
        },
      ],
      [
        3.6,
        k => {
          hero.visible = rope.visible = k != null
          if (k == null) return
          const a = -1.25 * Math.cos(k * Math.PI * 2) * (1 - k * 0.15)
          const L = 10
          const x = Math.sin(a) * L
          const y = 18 - Math.cos(a) * L
          hero.position.set(x, y, -12.6)
          hero.rotation.set(0, Math.cos(k * 6) * 0.4, a * 0.8)
          rope.position.set(x / 2, (18 + y) / 2, -12.8)
          rope.rotation.z = a
        },
      ],
      [
        5,
        (k, t) => {
          spider.visible = k != null
          if (k == null) return
          const d = Math.min(1, k * 4, (1 - k) * 4)
          spider.position.set(8.4, 16 - d * d * (3 - 2 * d) * 7.4 + Math.sin(t * 2.4) * 0.15, -11.8)
          spider.rotation.y = Math.sin(t * 1.4) * 0.7
        },
      ],
    )
    return { seats, sign: [4.4, 5.6, -11.6] }
  },

  /** The pattern of the ring floor. */
  ring(c, w, h) {
    c.fillStyle = '#6b4224'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? '#74492a' : '#653d20'
      c.fillRect(0, (i * h) / 10, w, h / 10 - 3)
    }
    c.fillStyle = '#d99a2e2e'
    c.beginPath()
    c.arc(w / 2, h / 2, h * 0.4, 0, TAU)
    c.fill()
    c.fillStyle = '#6b422466'
    for (const [x, y, r] of [
      [-70, -50, 30],
      [60, -80, 22],
      [30, 50, 38],
      [-90, 70, 20],
      [110, 20, 18],
    ]) {
      c.beginPath()
      c.arc(w / 2 + x, h / 2 + y, r, 0, TAU)
      c.fill()
    }
  },
}
