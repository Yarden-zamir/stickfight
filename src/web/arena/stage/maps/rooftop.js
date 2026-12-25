import { toon, glow } from '../../lib/materials.js'
import { hot, seeded, TAU } from '../../lib/math.js'
import { SIDES3, sign } from './kit.js'
import * as THREE from '../../vendor/three.js'

/** Rooftop: we fight on a real roof with nothing around it. The neighbours watch from their ledges, and the train is always late. */
export const rooftop = {
  name: 'Rooftop',
  sky: ['#070b2a', '#2f3f9f', '#ff6f9f'],
  ground: '#3d4569',
  spot: '#2c3352',
  kind: 'tiles',
  fog: '#2c3680',
  sun: '#b7ccff',
  fill: '#ff5fa0',
  own: true,
  stars: 0.5,

  build({ put, box, cyl, ball, live, side, seat, events, g, groundMat }) {
    const seats = []
    const wall = toon('#2a3160')
    const ledge = toon('#5a66a0')
    const steel = toon('#1b2148')
    const roof = box(33, 3, 26, [toon('#262d55'), toon('#262d55'), groundMat, wall, wall, wall], 0, -1.5, 5.2)
    roof.receiveShadow = true
    box(33, 0.35, 0.4, ledge, 0, 0.17, -7.6)
    cyl(1, 1, 0.01, wall, 0, -9, 0)
    for (const s of SIDES3) {
      const p = side(s)
      for (const [u, w, y, n] of s.n
        ? [[0, 12.4, 1, 6]]
        : [
            [-9.1, 7.6, 1, 4],
            [0, 8.6, 1.9, 4],
            [9.1, 7.6, 0.8, 4],
          ]) {
        box(w, 40, 7, wall, u, y - 20, -3.6, p)
        box(w + 0.3, 0.3, 0.5, ledge, u, y - 0.15, -0.2, p)
        box(w - 0.8, 0.95, 5, wall, u, y + 0.47, -4.2, p)
        box(w - 0.5, 0.2, 0.4, ledge, u, y + 0.92, -1.8, p)
        for (let i = 0; i < n; i++) seats.push(seat(s, u + (i - (n - 1) / 2) * 1.9, y, 0.75, 0))
        for (let i = 0; i < n - 1; i++) seats.push(seat(s, u + (i - (n - 2) / 2) * 1.9, y + 0.95, 2.4, 1))
      }
    }
    // A water tower and two neon signs, high above the heads.
    const tank = toon('#8a4f3a')
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      cyl(0.12, 0.12, 4.4, steel, -11.6 + x, 4, -14 + z, 6)
    cyl(1.9, 1.9, 2.8, tank, -11.6, 7.4, -14, 18)
    put(new THREE.ConeGeometry(2.2, 1.3, 18), steel, -11.6, 9.4, -14)
    const a = sign('FROMAGE', '#ff3d8f', 11, 3.2)
    const b = sign('24H', '#29d3ff', 5.4, 1.6)
    a.position.set(1.4, 8.6, -14.4)
    b.position.set(11.6, 5.6, -13.6)
    g.add(a, b)
    box(11.8, 3.8, 0.3, toon('#0e1230'), 1.4, 8.6, -14.8)
    box(5.6, 2, 0.3, toon('#0e1230'), 11.6, 5.6, -14)
    for (const x of [-3, 5.8]) box(0.3, 5, 0.3, steel, x, 5, -15)
    live(t => {
      a.material.opacity = 0.88 + 0.12 * Math.sin(t * 1.3)
      b.material.opacity = Math.sin(t * 7) * Math.sin(t * 2.3) > 0.82 ? 0.35 : 1
    })
    // The elevated line: a train with bright windows crosses every twenty seconds.
    box(170, 0.7, 2.6, steel, 0, 5.1, -22)
    for (let k = -6; k <= 6; k++) box(0.9, 40, 0.9, steel, k * 12, -15, -22)
    const train = new THREE.Group()
    const body = toon('#c8d2f0')
    const lit = glow('#ffe9a8', 1.35)
    for (let k = 0; k < 5; k++) {
      box(8.6, 2.7, 2, body, k * 9, 1.35, 0, train)
      box(8.7, 0.35, 2.05, toon('#ff4f8f'), k * 9, 0.5, 0, train)
      for (let q = 0; q < 4; q++) box(1.35, 1.05, 0.1, lit, k * 9 - 3 + q * 2, 1.75, 1.02, train)
    }
    train.position.set(-200, 5.5, -22)
    g.add(train)
    live(t => (train.position.x = ((t * 1.5) % 30) * 13 - 130))
    for (const [z, c, n, lo, hi, w] of [
      [-40, '#1b2260', 13, 4, 21, 8],
      [-58, '#2c367f', 13, 14, 30, 11],
      [-80, '#4b4a9c', 13, 22, 40, 15],
    ]) {
      const m = new THREE.MeshBasicMaterial({ color: c, fog: false })
      for (let k = 0; k < n; k++) {
        const h = lo + seeded(k + z) * (hi - lo)
        box(w * 0.82, 70, 4, m, (k - (n - 1) / 2) * w * 1.05, h - 35, z)
        if (z === -40)
          for (let q = 0; q < 3; q++)
            if (seeded(k * 5 + q) > 0.4)
              box(
                3.4,
                0.5,
                0.1,
                glow('#ffd98a', 0.9),
                (k - (n - 1) / 2) * w * 1.05 + (seeded(k + q) - 0.5) * 1.6,
                h - 2.4 - q * 2.2,
                z + 2.1,
              )
      }
    }
    put(new THREE.CircleGeometry(11, 48), glow('#fff0b8', 1), 24, 34, -110)
    for (const [x, y, r] of [
      [-3, 3, 2.4],
      [4, -1, 1.7],
      [-1, -5, 1.4],
    ])
      put(
        new THREE.CircleGeometry(r, 24),
        new THREE.MeshBasicMaterial({ color: '#e6cf88', fog: false }),
        24 + x,
        34 + y,
        -109.6,
      )

    for (const q of [-1, 1]) {
      const m = put(
        new THREE.CylinderGeometry(3.4, 0.25, 60, 14, 1, true).translate(0, 30, 0),
        new THREE.MeshBasicMaterial({
          color: hot('#9fc4ff', 0.5),
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          fog: false,
        }),
        q * 26,
        0,
        -50,
      )
      live((t, st) => m.rotation.set(-0.15, 0, q * -0.3 + Math.sin(t * 0.22 + q) * 0.3 + q * st.cheer * 0.12))
    }
    // A blimp with the news, fireworks over the skyline, and pigeons in a hurry.
    const ship = new THREE.Group()
    ball(3, toon('#d8def5'), 0, 0, 0, ship).scale.set(2.1, 0.9, 0.9)
    ball(1.1, steel, 0, -2.9, 0, ship).scale.set(1.5, 0.5, 0.7)
    box(2.4, 3.4, 0.25, toon('#ff4f8f'), -5.9, 0.4, 0, ship)
    const news = sign('FIGHT NIGHT', '#ff3d8f', 7.6, 2.2)
    news.position.set(0.3, 0.1, 2.9)
    ship.add(news)
    g.add(ship)
    const sparks = [0, 1, 2].map(b => ({
      x: [-13, 9, -2][b],
      y: [16, 18.5, 20][b],
      list: Array.from({ length: 18 }, (_, i) =>
        put(new THREE.SphereGeometry(0.24, 6, 5), glow(['#ffd23f', '#ff5fa8', '#6ae0ff'][b], 1.8)),
      ),
      dir: Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * TAU
        const q = i % 2 ? 1 : 0.55
        return [Math.cos(a) * q, Math.sin(a) * q]
      }),
    }))
    const flock = Array.from({ length: 8 }, () => {
      const b = new THREE.Group()
      const m = toon('#aeb8dc', { side: THREE.DoubleSide })
      ball(0.22, m, 0, 0, 0, b).scale.x = 1.9
      const w = [-1, 1].map(q => {
        const f = put(new THREE.PlaneGeometry(0.5, 0.95).translate(0, 0.47, 0), m, 0, 0, 0, b)
        return f
      })
      g.add(b)
      return { b, w }
    })
    events(
      [
        6.5,
        k => {
          ship.visible = k != null
          if (k != null) ship.position.set(-34 + k * 68, 19.5 + Math.sin(k * 7) * 0.6, -34)
        },
      ],
      [
        4,
        k =>
          sparks.forEach((s, b) =>
            s.list.forEach((m, i) => {
              const q = k == null ? 0 : (k - b * 0.22) / 0.5
              m.visible = k != null && q > 0 && q < 1
              if (!m.visible) return
              const e = 1 - (1 - q) ** 3
              m.position.set(s.x + s.dir[i][0] * e * 5.4, s.y + s.dir[i][1] * e * 5.4 - q * q * 1.6, -35)
              m.scale.setScalar(1.15 - q)
            }),
          ),
      ],
      [
        3.4,
        (k, t) =>
          flock.forEach(({ b, w }, i) => {
            b.visible = k != null
            if (k == null) return
            b.position.set(
              24 - k * 54 + (i % 4) * 1.7,
              8.2 + k * 4 + Math.sin(i * 2.1) * 1.3 + Math.sin(t * 3 + i) * 0.2,
              -17 - (i % 3),
            )
            w.forEach((f, q) => (f.rotation.x = (q ? 1 : -1) * (0.9 + Math.sin(t * 22 + i) * 0.75)))
          }),
      ],
    )
    return { seats, sign: [4.2, 4.4, -12.2] }
  },

  /** The pattern of the ring floor. */
  ring(c, w, h) {
    c.fillStyle = '#343b60'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#8fa0dc55'
    c.lineWidth = 16
    c.beginPath()
    c.arc(w / 2, h / 2, h * 0.41, 0, TAU)
    c.stroke()
    c.fillStyle = '#8fa0dc55'
    c.beginPath()
    c.arc(w / 2, h / 2 + 22, 74, 0, TAU)
    c.arc(w / 2 - 72, h / 2 - 54, 40, 0, TAU)
    c.arc(w / 2 + 72, h / 2 - 54, 40, 0, TAU)
    c.fill()
    for (const x of [60, w - 60]) for (let i = 0; i < 6; i++) c.fillRect(x - 24, 30 + i * 74, 48, 34)
  },
}
