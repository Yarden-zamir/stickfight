// The mice in the stands: fans with a favourite, a temper and something to say.
// They only watch. Everything they do follows from what the engine decided, and the same match always gets the same comments.
import { toon } from '../lib/materials.js'
import { clamp, seeded } from '../lib/math.js'
import * as THREE from '../vendor/three.js'

const COUNT = 56

export function createCrowd({ scene }) {
  // They are the background of a fight: two rows of plain round shapes in one tone taken from the arena, with eyes and nothing else.
  // They keep still until something happens. A handful wear something to notice.
  // Where they sit is up to the arena: place() moves them in when the scene changes.
  const seats = Array.from({ length: COUNT }, (_, i) => {
    const k = seeded(i)
    const k2 = seeded(i + 200)
    return {
      i,
      on: false,
      row: 0,
      x: 0,
      y: 0,
      z: 0,
      turn: 0,
      k,
      k2,
      size: 1,
      lift: 0,
      busy: 0,
      anger: 0,
      sleepy: seeded(i + 800) > 0.95,
      base: new THREE.Color(),
    }
  })
  const ball = (r, a = 22, b = 16) => new THREE.SphereGeometry(r, a, b)
  const dark = new THREE.MeshBasicMaterial({ color: '#1a1022' })
  const fur = toon('#fff')
  const slice = new THREE.CylinderGeometry(0.36, 0.36, 0.2, 6, 1, false, -0.42, 0.84)
  slice.translate(0, 0, -0.18)
  slice.rotateX(1.25)
  const mesh = (g, m, shadow) => {
    const q = new THREE.InstancedMesh(g, m, COUNT)
    q.frustumCulled = false
    q.castShadow = !!shadow
    scene.add(q)
    return q
  }
  const P = {
    body: mesh(ball(0.5), fur),
    mouth: mesh(ball(0.13, 12, 8), dark),
    cheese: mesh(slice, toon('#ffd23f', { emissive: '#7a4a00', emissiveIntensity: 0.5 })),
  }
  for (const s of [0, 1])
    Object.assign(P, {
      ['ear' + s]: mesh(ball(0.27), fur),
      ['eye' + s]: mesh(ball(0.07, 6, 5), dark),
      ['brow' + s]: mesh(new THREE.BoxGeometry(0.24, 0.065, 0.05), dark),
      ['paw' + s]: mesh(ball(0.14, 7, 5), fur),
    })
  // Six of them dressed up: a bow, a party hat, a flower, round glasses, a beanie, or a little one on the head.
  const soft = (c, g, x, y, z, sx = 1, sy = sx, sz = sx) => {
    const m = new THREE.Mesh(g, toon(c))
    m.position.set(x, y, z)
    m.scale.set(sx, sy, sz)
    return m
  }
  const group = (...m) => {
    const g = new THREE.Group()
    g.add(...m)
    scene.add(g)
    g.matrixAutoUpdate = false
    return g
  }
  const TAU5 = (Math.PI * 2) / 5
  const WEAR = [
    () =>
      group(
        soft('#e58fa6', ball(0.13), -0.13, 0.5, 0.22, 1.1, 0.8, 0.5),
        soft('#e58fa6', ball(0.13), 0.13, 0.5, 0.22, 1.1, 0.8, 0.5),
        soft('#c96a84', ball(0.07), 0, 0.5, 0.26),
      ),
    () =>
      group(
        soft('#8fb8e0', new THREE.ConeGeometry(0.2, 0.46, 12), 0, 0.68, 0),
        soft('#f4e3b0', ball(0.075), 0, 0.93, 0),
      ),
    () =>
      group(
        ...[0, 1, 2, 3, 4].map(k =>
          soft(
            '#f3efe6',
            ball(0.075, 7, 5),
            0.25 + Math.cos(k * TAU5) * 0.1,
            0.47 + Math.sin(k * TAU5) * 0.1,
            0.24,
            1,
            1,
            0.6,
          ),
        ),
        soft('#e9c25a', ball(0.06), 0.25, 0.47, 0.28),
      ),
    () =>
      group(
        ...[-1, 1].map(k => soft('#3b3046', new THREE.TorusGeometry(0.13, 0.022, 5, 18), k * 0.185, 0.06, 0.49)),
        soft('#3b3046', new THREE.BoxGeometry(0.11, 0.025, 0.025), 0, 0.07, 0.51),
      ),
    () =>
      group(
        soft('#8ab89a', new THREE.SphereGeometry(0.47, 16, 7, 0, Math.PI * 2, 0, 1.05), 0, 0.1, 0),
        soft('#e8efe0', ball(0.09), 0, 0.6, 0),
      ),
    () =>
      group(
        soft('#d9c8bd', ball(0.23), 0, 0.68, 0),
        soft('#d9c8bd', ball(0.12), -0.16, 0.87, 0, 1, 1, 0.5),
        soft('#d9c8bd', ball(0.12), 0.16, 0.87, 0, 1, 1, 0.5),
        ...[-1, 1]
          .map(k => new THREE.Mesh(ball(0.032, 6, 5), dark))
          .map((m, k) => (m.position.set((k ? 1 : -1) * 0.08, 0.7, 0.215), m)),
        soft('#c98a94', ball(0.03), 0, 0.65, 0.23),
      ),
  ]
  const dressed = WEAR.map(w => ({ q: null, g: w() }))
  const helmets = mesh(
    ball(0.74, 20, 14),
    new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.16, depthWrite: false }),
  )
  helmets.visible = false
  const sign = createSign(scene, dark)
  let waveX = 99 // where the wave through the stands is
  const red = new THREE.Color('#ff3b1f')
  const tone = new THREE.Color() // the light of this arena

  // Scratch values, so that a frame allocates little
  const col = new THREE.Color()
  const root = new THREE.Matrix4()
  const part = new THREE.Matrix4()
  const out = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const one = new THREE.Vector3()
  /** Places part m of mouse i relative to its body. */
  const put = (m, i, x, y, z, sx = 1, sy = sx, sz = sx, rz = 0) => {
    part.compose(
      v.set(x, y, z),
      q.setFromEuler(e.set(0, 0, rz)),
      one.set(Math.max(sx, 1e-4), Math.max(sy, 1e-4), Math.max(sz, 1e-4)),
    )
    m.setMatrixAt(i, out.multiplyMatrices(root, part))
  }

  /** st: cheer 0..1.4, fans {a, b} joy of each side, mad {a, b} 0..1, at {a, b} and focus on the x axis, hot, sad: side that lost. */
  function update(dt, clock, st) {
    waveX += dt * 26
    const fresh = !tone.equals(st.tone)
    if (fresh) tone.copy(st.tone)
    for (const s of seats) {
      if (!s.on) continue
      const joy = s.sleepy ? 0 : clamp(st.cheer * 0.3 + st.fans[s.team] * 0.9 - 0.3, 0, 1)
      const anger = clamp(Math.max(...['a', 'b'].map(k => st.mad[k] * clamp(1.7 - Math.abs(s.x - st.at[k]) / 7.5))))
      s.anger += (anger - s.anger) * clamp(dt * 7)
      s.busy = Math.max(0, s.busy - dt)
      const m = s.anger
      const wave = Math.exp(-(((s.x - waveX) / 1.5) ** 2))
      const sad = st.sad && s.team === st.sad ? 1 : 0
      const happy = joy * (1 - m) * (1 - sad)
      const hold = m > 0.9 && s.z < -6 && s.i % 3 && !s.busy ? 1 : 0
      s.lift += ((hold ? 1 : clamp(happy * 1.5 - 0.3 + wave)) - s.lift) * clamp(dt * 14)
      const hop = Math.abs(Math.sin(clock * (5 + s.k * 4) + s.k * 9)) * (happy * 0.42) + wave * 0.55
      const stomp = Math.abs(Math.sin(clock * 6.2)) * 0.24 * m * m
      const shake = m > 0.9 ? Math.sin(clock * 47 + s.i) * 0.025 : 0
      const talk = s.talk > 0 ? ((s.talk -= dt), 0.12 * Math.abs(Math.sin(clock * 15))) : 0
      const y = s.y + (s.isle?.dy || 0) + Math.max(hop * (1 - m * 0.8), stomp) + talk
      const squash = 1 - stomp * 0.25 - sad * 0.14
      s.top = y
      root.compose(
        v.set(s.x + shake, y, s.z),
        q.setFromEuler(
          e.set(
            m * 0.16 - happy * 0.1 + sad * 0.25,
            s.turn * 0.35 + Math.atan2(st.focus - s.x, -s.z) * 0.65,
            Math.sin(clock * 1.3 + s.k * 20) * 0.025,
          ),
        ),
        one.set(2 - squash, squash, 1).multiplyScalar(s.size),
      )
      const i = s.i
      const open = clamp(happy * 1.2 + (m > 0.6 ? 0.5 + 0.5 * Math.sin(clock * 9 + s.k * 6) : 0) + talk * 7 + wave)
      const blink = s.sleepy || Math.sin(clock * 0.9 + s.k * 40) > 0.994 ? 0.12 : 1
      const up = s.lift > 0.06 ? 1 : 0
      const cross = m > 0.5 ? clamp(m * 2.4 - 1) : 0
      if (helmets.visible) put(helmets, i, 0, 0.12, 0)
      put(P.body, i, 0, 0, 0, 1, 0.96, 0.94)
      put(
        P.mouth,
        i,
        0,
        -0.19,
        0.4,
        ...(open > 0.35 && s.i % 2 ? [0.3 + open * 0.5, 0.1 + open * 0.7, 0.6] : [0, 0, 0]),
      )
      put(
        P.cheese,
        i,
        0,
        1.0,
        0.16,
        hold ? clamp(s.lift * 1.2) : 0,
        undefined,
        undefined,
        Math.sin(clock * 6.2 + s.k) * 0.2,
      )
      for (const h of [0, 1]) {
        const z = h ? 1 : -1
        const droop = m * 0.45 + sad * 0.7 + (s.sleepy ? 0.5 : 0)
        put(P['ear' + h], i, z * (0.36 + droop * 0.08), 0.42 - droop * 0.1, -0.02, 1, 1 - droop * 0.25, 0.5, -z * droop)
        put(P['eye' + h], i, z * 0.185, 0.03, 0.445, 1.05, blink * (sad ? 0.4 : 1 + happy * 0.2), 0.8)
        put(P['brow' + h], i, z * 0.18, 0.19, 0.455, cross * 0.8, undefined, undefined, z * 0.45 * m)
        // paws only show when they go up
        put(P['paw' + h], i, z * (0.44 - (hold ? 0.24 : 0)), 0.05 + s.lift * 0.62, 0.2, up)
      }
      if (Math.abs(m - (s.shown ?? -1)) > 0.02 || fresh || s.fresh) {
        s.fresh = false
        s.shown = m
        col
          .copy(s.base)
          .lerp(tone, 0.38)
          .lerp(red, m * 0.4)
        for (const k of ['body', 'ear0', 'ear1', 'paw0', 'paw1']) {
          P[k].setColorAt(i, col)
          P[k].instanceColor.needsUpdate = true
        }
      }
    }
    if (helmets.visible) helmets.instanceMatrix.needsUpdate = true
    for (const { q: s, g } of dressed) {
      if (!(g.visible = !!s)) continue
      P.body.getMatrixAt(s.i, g.matrix)
      g.matrix.multiply(part.makeScale(1, 1 / 0.96, 1 / 0.94))
      g.matrixWorldNeedsUpdate = true
    }
    for (const k in P) P[k].instanceMatrix.needsUpdate = true
    const mad = Math.max(st.mad.a, st.mad.b)
    sign.update(dt, clock, mad, mad > 0.9 ? 'BOOO!' : mad > 0.6 ? 'ZZZ...' : st.hot ? 'FINISH IT!' : null)
  }
  return {
    seats,
    update,
    /** Everybody takes the seats of this arena. Heights are those of the seat, so nobody hovers. */
    place(map) {
      const list = map.seats
      const zero = new THREE.Matrix4().makeScale(0, 0, 0)
      const all = [...Object.values(P), helmets]
      seats.forEach((s, i) => {
        const p = list[i]
        s.on = !!p
        all.forEach(m => m.setMatrixAt(i, zero))
        if (!p) return
        s.size = (p.small ? 0.8 : 1.16) + s.k2 * 0.12 - (!p.small && s.k > 0.9 ? 0.26 : 0)
        Object.assign(s, { isle: null }, p, {
          y: p.y + s.size * 0.3,
          team: p.x < 0 ? 'a' : 'b',
          top: p.y,
          fresh: true,
          anger: 0,
          lift: 0,
        })
        s.base.set('#d8c8c0').multiplyScalar(p.row ? 0.62 : 0.82)
      })
      all.forEach(m => (m.instanceMatrix.needsUpdate = true))
      helmets.visible = !!map.glass
      const front = seats.filter(s => s.on && !s.row && !s.sleepy).sort((a, b) => a.x - b.x)
      dressed.forEach(
        (d, n) => (d.q = map.glass && n !== 3 ? null : front[Math.floor(((n + 0.5) * front.length) / dressed.length)]),
      )
      sign.moveTo(map.sign)
    },
    wave() {
      waveX = -19
    },
    /** A mouse near x that throws what it holds. */
    thrower(x, n) {
      const near = seats.filter(s => s.on && Math.abs(s.x - x) < 7 && s.z < -6)
      return near[(n * 11 + 5) % near.length] || seats[0]
    },
  }
}

/** One fan brought a sign, and only holds it up when there is something to say: a dull fight, or the final beats. */
function createSign(scene, dark) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 192
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const group = new THREE.Group()
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map }))
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 1.12), dark)
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 5), toon('#8a5a34'))
  back.position.z = -0.02
  stick.position.set(0, -0.95, -0.05)
  group.add(board, back, stick)
  scene.add(group)
  let at = [0, 0, 0]
  let shown = null
  let rise = 0
  let turn = 1 // 0 is edge on: then the text changes

  function paint(text) {
    const g = canvas.getContext('2d')
    g.fillStyle = '#ece0cb'
    g.fillRect(0, 0, 384, 192)
    g.fillStyle = '#d9543c'
    g.fillRect(0, 0, 384, 16)
    g.fillRect(0, 176, 384, 16)
    g.fillStyle = '#1a1022'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    let size = 104
    do g.font = `italic 900 ${(size -= 4)}px ui-sans-serif,system-ui,sans-serif`
    while (g.measureText(text).width > 350 && size > 24)
    g.fillText(text, 192, 100)
    map.needsUpdate = true
  }

  return {
    moveTo(place) {
      at = place
      rise = 0
    },
    update(dt, clock, mad, text) {
      rise += ((text ? 1 : 0) - rise) * clamp(dt * 9)
      group.visible = rise > 0.03
      if (text && text !== shown) {
        turn -= dt * 7
        if (shown === null || turn <= 0) {
          shown = text
          paint(text)
          turn = 0
        }
      } else turn = Math.min(1, turn + dt * 7)
      group.position.set(at[0], at[1] - 1.6 + rise * 1.6, at[2])
      group.scale.set(Math.max(0.02, turn), 1, 1)
      group.rotation.z = Math.sin(clock * (2 + mad * 4)) * (0.06 + mad * 0.08)
    },
  }
}
