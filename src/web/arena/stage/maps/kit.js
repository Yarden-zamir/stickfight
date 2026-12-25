import { toon } from '../../lib/materials.js'
import { seeded } from '../../lib/math.js'
import { calm } from '../../lib/ring.js'
import { NOISE, VUV, clockU } from '../../lib/shaders.js'
import * as THREE from '../../vendor/three.js'

/** Seconds of the fight's clock between the starts of two events. */
const GAP = 8

/** Three sides of the arena: the long one behind the fight and a wing at either end. x runs along a side, z points to the fight. */
export const SIDES3 = [
  [-12.6, -9, 12.6, -9],
  [-20, 3.4, -14, -8.2],
  [14, -8.2, 20, 3.4],
].map(([x0, z0, x1, z1], n) => ({
  n,
  L: Math.hypot(x1 - x0, z1 - z0),
  x: (x0 + x1) / 2,
  z: (z0 + z1) / 2,
  turn: Math.atan2(z0 - z1, x1 - x0),
}))

/** Shorthands for building in a group. Everything in alive runs once per frame. */
export function createKit(parent, alive, groundMat) {
  const put = (geo, mat, x = 0, y = 0, z = 0, p = parent) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    p.add(m)
    return m
  }
  return {
    g: parent,
    groundMat,
    put,
    box: (w, h, d, c, x, y, z, p) => put(new THREE.BoxGeometry(w, h, d), c, x, y, z, p),
    cyl: (a, b, h, c, x, y, z, n = 12, p) => put(new THREE.CylinderGeometry(a, b, h, n), c, x, y, z, p),
    ball: (r, c, x, y, z, p) => put(new THREE.SphereGeometry(r, 26, 18), c, x, y, z, p),
    disc: (r, c, x, y, z, p) => put(new THREE.CircleGeometry(r, 44), c, x, y, z, p),
    live: fn => alive.push(fn),
    /** Events take turns: fn(k) runs with k from 0 to 1 while its turn lasts and gets null once when it is over. */
    events(...list) {
      alive.durations = list.map(q => q[0])
      list.forEach(([dur, fn], i) => {
        let on = true
        alive.push((t, st) => {
          const T = t + 5.5
          const turn = Math.floor(T / GAP)
          const k = (T - turn * GAP) / dur
          const mine = !calm && turn % list.length === i && k < 1
          if (mine) {
            on = true
            alive.now = i
            fn(k, t, st)
          } else if (on) {
            on = false
            if (alive.now === i) alive.now = null
            fn(null, t, st)
          }
        })
      })
    },
    /** A mouse on its own, for special appearances. */
    mouse(c = '#c9b5a8', size = 1) {
      const m = new THREE.Group()
      const f = toon(c)
      const d = new THREE.MeshBasicMaterial({ color: '#1a1022' })
      const add = (rad, mat, x, y, z) => {
        const q = new THREE.Mesh(new THREE.SphereGeometry(rad, 18, 12), mat)
        q.position.set(x, y, z)
        m.add(q)
        return q
      }
      add(0.5, f, 0, 0, 0)
      for (const q of [-1, 1]) {
        add(0.27, f, q * 0.36, 0.42, -0.02).scale.z = 0.5
        add(0.07, d, q * 0.185, 0.03, 0.47)
      }
      m.scale.setScalar(size)
      parent.add(m)
      return m
    },
    side(s) {
      const g = new THREE.Group()
      g.position.set(s.x, 0, s.z)
      g.rotation.y = s.turn
      parent.add(g)
      return g
    },
    /** A seat on a side: u along it, y the height of the surface, d how far back. */
    seat: (s, u, y, d, row, more) => ({
      x: s.x + Math.cos(s.turn) * u - Math.sin(s.turn) * d,
      y,
      z: s.z - Math.sin(s.turn) * u - Math.cos(s.turn) * d,
      turn: s.turn,
      row,
      ...more,
    }),
  }
}

export function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
  }
  return t
}

/** A neon sign. */
export function sign(text, color, w, h) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      map: canvas(512, 148, g => {
        g.font = 'italic 900 104px ui-sans-serif,system-ui,sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.lineJoin = 'round'
        g.strokeStyle = color
        g.lineWidth = 16
        g.shadowColor = color
        g.shadowBlur = 22
        g.strokeText(text, 256, 78, 480)
        g.shadowBlur = 0
        g.fillStyle = '#fff'
        g.fillText(text, 256, 78, 480)
      }),
    }),
  )
}

export const planks = (a, b, rx, ry) =>
  canvas(
    256,
    256,
    g => {
      g.fillStyle = a
      g.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? '#ffffff0a' : '#0000000f'
        g.fillRect(i * 64, 0, 64, 256)
        g.fillStyle = b
        g.fillRect(i * 64, 0, 4, 256)
        g.fillRect(i * 64, (i * 97) % 256, 64, 4)
      }
    },
    [rx, ry],
  )

export const lava = (k = 1, sx = 5, sy = 7, v = 1.5) =>
  new THREE.ShaderMaterial({
    uniforms: { t: clockU, k: { value: k } },
    fog: false,
    side: THREE.DoubleSide,
    vertexShader: VUV,
    fragmentShader: `varying vec2 vUv;uniform float t,k;${NOISE}void main(){float f=fbm(vec2(vUv.x*${sx.toFixed(1)},vUv.y*${sy.toFixed(1)}+t*${v.toFixed(2)}));vec3 c=mix(vec3(.62,.08,.01),vec3(1.5,.72,.14),smoothstep(.34,.72,f));gl_FragColor=vec4(c*k,1.);}`,
  })

/** A mountain range as one flat shape: distance is told by colour alone. */
export function ridge(seed, w, low, high, color, z, n = 14, sharp = 0) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, -12)
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * w
    const y = low + seeded(seed + i) * (high - low)
    if (sharp || !i) s.lineTo(x, y)
    else s.quadraticCurveTo(x - w / n / 2, Math.max(y, low + seeded(seed + i - 1) * (high - low)) + 1.5, x, y)
  }
  s.lineTo(w / 2, -12)
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 6), new THREE.MeshBasicMaterial({ color, fog: false }))
  m.position.z = z
  return m
}
