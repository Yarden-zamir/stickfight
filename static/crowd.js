// The mice in the stands: fans with a favourite, a temper and something to say.
// They only watch. Everything they do follows from what the engine decided, and the same match always gets the same comments.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), COUNT = 56

export function createCrowd({ T3, scene, toon, seeded }) {
  // They are the background of a fight: two rows of plain round shapes in one tone taken from the arena, with eyes and nothing else.
  // They keep still until something happens. A handful wear something to notice.
  // Where they sit is up to the arena: place() moves them in when the scene changes.
  const seats = Array.from({ length: COUNT }, (_, i) => { const k = seeded(i), k2 = seeded(i + 200); return { i, on: false, row: 0, x: 0, y: 0, z: 0, turn: 0, k, k2, size: 1, lift: 0, busy: 0, anger: 0, sleepy: seeded(i + 800) > .95, base: new T3.Color() } })
  const ball = (r, a = 22, b = 16) => new T3.SphereGeometry(r, a, b), dark = new T3.MeshBasicMaterial({ color: '#1a1022' }), fur = toon('#fff')
  const slice = new T3.CylinderGeometry(.36, .36, .2, 6, 1, false, -.42, .84); slice.translate(0, 0, -.18); slice.rotateX(1.25)
  const mesh = (g, m, shadow) => { const q = new T3.InstancedMesh(g, m, COUNT); q.frustumCulled = false; q.castShadow = !!shadow; scene.add(q); return q }
  const P = { body: mesh(ball(.5), fur), mouth: mesh(ball(.13, 12, 8), dark), cheese: mesh(slice, toon('#ffd23f', { emissive: '#7a4a00', emissiveIntensity: .5 })) }
  for (const s of [0, 1]) Object.assign(P, { ['ear' + s]: mesh(ball(.27), fur), ['eye' + s]: mesh(ball(.07, 6, 5), dark), ['brow' + s]: mesh(new T3.BoxGeometry(.24, .065, .05), dark), ['paw' + s]: mesh(ball(.14, 7, 5), fur) })
  // Six of them dressed up: a bow, a party hat, a flower, round glasses, a beanie, or a little one on the head.
  const soft = (c, g, x, y, z, sx = 1, sy = sx, sz = sx) => { const m = new T3.Mesh(g, toon(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m }, group = (...m) => { const g = new T3.Group(); g.add(...m); scene.add(g); g.matrixAutoUpdate = false; return g }
  const WEAR = [
    () => group(soft('#e58fa6', ball(.13), -.13, .5, .22, 1.1, .8, .5), soft('#e58fa6', ball(.13), .13, .5, .22, 1.1, .8, .5), soft('#c96a84', ball(.07), 0, .5, .26)),
    () => group(soft('#8fb8e0', new T3.ConeGeometry(.2, .46, 12), 0, .68, 0), soft('#f4e3b0', ball(.075), 0, .93, 0)),
    () => group(...[0, 1, 2, 3, 4].map(k => soft('#f3efe6', ball(.075, 7, 5), .25 + Math.cos(k * TAU5) * .1, .47 + Math.sin(k * TAU5) * .1, .24, 1, 1, .6)), soft('#e9c25a', ball(.06), .25, .47, .28)),
    () => group(...[-1, 1].map(k => soft('#3b3046', new T3.TorusGeometry(.13, .022, 5, 18), k * .185, .06, .49)), soft('#3b3046', new T3.BoxGeometry(.11, .025, .025), 0, .07, .51)),
    () => group(soft('#8ab89a', new T3.SphereGeometry(.47, 16, 7, 0, Math.PI * 2, 0, 1.05), 0, .1, 0), soft('#e8efe0', ball(.09), 0, .6, 0)),
    () => group(soft('#d9c8bd', ball(.23), 0, .68, 0), soft('#d9c8bd', ball(.12), -.16, .87, 0, 1, 1, .5), soft('#d9c8bd', ball(.12), .16, .87, 0, 1, 1, .5), ...[-1, 1].map(k => new T3.Mesh(ball(.032, 6, 5), dark)).map((m, k) => (m.position.set((k ? 1 : -1) * .08, .7, .215), m)), soft('#c98a94', ball(.03), 0, .65, .23))]
  const TAU5 = Math.PI * 2 / 5, dressed = WEAR.map(w => ({ q: null, g: w() }))
  const helmets = mesh(ball(.74, 20, 14), new T3.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: .16, depthWrite: false })); helmets.visible = false
  // One fan brought a sign, and only holds it up when there is something to say: a dull fight, or the final beats.
  const signs = [3.2].map((x, i) => {
    const c = document.createElement('canvas'); c.width = 384; c.height = 192; const map = new T3.CanvasTexture(c); map.colorSpace = T3.SRGBColorSpace; const g = new T3.Group(), board = new T3.Mesh(new T3.PlaneGeometry(2, 1), new T3.MeshBasicMaterial({ map })), back = new T3.Mesh(new T3.PlaneGeometry(2.12, 1.12), dark), stick = new T3.Mesh(new T3.CylinderGeometry(.04, .04, 1.2, 5), toon('#8a5a34')); back.position.z = -.02; stick.position.set(0, -.95, -.05); g.add(board, back, stick); scene.add(g)
    return { i, g, c, map, at: [0, 0, 0], text: null, turn: 1 }
  })
  function paint(s, text, color) {
    const x = s.c.getContext('2d'); x.fillStyle = '#ece0cb'; x.fillRect(0, 0, 384, 192); x.fillStyle = color; x.fillRect(0, 0, 384, 16); x.fillRect(0, 176, 384, 16); x.fillStyle = '#1a1022'; x.textAlign = 'center'; x.textBaseline = 'middle'; let size = 104; do x.font = `italic 900 ${size -= 4}px ui-sans-serif,system-ui,sans-serif`; while (x.measureText(text).width > 350 && size > 24); x.fillText(text, 192, 100); s.map.needsUpdate = true
  }
  let waveX = 99, red = new T3.Color('#ff3b1f'), tone = new T3.Color(), col = new T3.Color()
  const root = new T3.Matrix4(), part = new T3.Matrix4(), out = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), v = new T3.Vector3(), one = new T3.Vector3()
  const put = (m, i, x, y, z, sx = 1, sy = sx, sz = sx, rz = 0) => { part.compose(v.set(x, y, z), q.setFromEuler(e.set(0, 0, rz)), one.set(Math.max(sx, 1e-4), Math.max(sy, 1e-4), Math.max(sz, 1e-4))); m.setMatrixAt(i, out.multiplyMatrices(root, part)) }

  /** st: cheer 0..1.4, fans {a, b} joy of each side, mad {a, b} 0..1, at {a, b} and focus on the x axis, hot, sad: side that lost. */
  function update(dt, clock, st) {
    waveX += dt * 26; const fresh = !tone.equals(st.tone); if (fresh) tone.copy(st.tone)
    for (const s of seats) {
      if (!s.on) continue
      const joy = s.sleepy ? 0 : cl(st.cheer * .3 + st.fans[s.team] * .9 - .3, 0, 1), anger = cl(Math.max(...['a', 'b'].map(k => st.mad[k] * cl(1.7 - Math.abs(s.x - st.at[k]) / 7.5)))); s.anger += (anger - s.anger) * cl(dt * 7); s.busy = Math.max(0, s.busy - dt)
      const m = s.anger, wave = Math.exp(-(((s.x - waveX) / 1.5) ** 2)), sad = st.sad && s.team === st.sad ? 1 : 0, happy = joy * (1 - m) * (1 - sad), hold = m > .9 && s.z < -6 && s.i % 3 && !s.busy ? 1 : 0; s.lift += ((hold ? 1 : cl(happy * 1.5 - .3 + wave)) - s.lift) * cl(dt * 14)
      const hop = Math.abs(Math.sin(clock * (5 + s.k * 4) + s.k * 9)) * (happy * .42) + wave * .55, stomp = Math.abs(Math.sin(clock * 6.2)) * .24 * m * m, shake = m > .9 ? Math.sin(clock * 47 + s.i) * .025 : 0, talk = s.talk > 0 ? (s.talk -= dt, .12 * Math.abs(Math.sin(clock * 15))) : 0
      const y = s.y + (s.isle?.dy || 0) + Math.max(hop * (1 - m * .8), stomp) + talk, squash = 1 - stomp * .25 - sad * .14; s.top = y
      root.compose(v.set(s.x + shake, y, s.z), q.setFromEuler(e.set(m * .16 - happy * .1 + sad * .25, s.turn * .35 + Math.atan2(st.focus - s.x, -s.z) * .65, Math.sin(clock * 1.3 + s.k * 20) * .025)), one.set(2 - squash, squash, 1).multiplyScalar(s.size)); const i = s.i, open = cl(happy * 1.2 + (m > .6 ? .5 + .5 * Math.sin(clock * 9 + s.k * 6) : 0) + talk * 7 + wave)
      const blink = s.sleepy || Math.sin(clock * .9 + s.k * 40) > .994 ? .12 : 1, up = s.lift > .06 ? 1 : 0, cross = m > .5 ? cl(m * 2.4 - 1) : 0
      if (helmets.visible) put(helmets, i, 0, .12, 0)
      put(P.body, i, 0, 0, 0, 1, .96, .94); put(P.mouth, i, 0, -.19, .4, ...(open > .35 && s.i % 2 ? [.3 + open * .5, .1 + open * .7, .6] : [0, 0, 0])); put(P.cheese, i, 0, 1.0, .16, hold ? cl(s.lift * 1.2) : 0, undefined, undefined, Math.sin(clock * 6.2 + s.k) * .2)
      for (const h of [0, 1]) { const z = h ? 1 : -1, droop = m * .45 + sad * .7 + (s.sleepy ? .5 : 0); put(P['ear' + h], i, z * (.36 + droop * .08), .42 - droop * .1, -.02, 1, 1 - droop * .25, .5, -z * droop); put(P['eye' + h], i, z * .185, .03, .445, 1.05, blink * (sad ? .4 : 1 + happy * .2), .8); put(P['brow' + h], i, z * .18, .19, .455, cross * .8, undefined, undefined, z * .45 * m); put(P['paw' + h], i, z * (.44 - (hold ? .24 : 0)), .05 + s.lift * .62, .2, up) } // paws only show when they go up
      if (Math.abs(m - (s.shown ?? -1)) > .02 || fresh || s.fresh) { s.fresh = false; s.shown = m; col.copy(s.base).lerp(tone, .38).lerp(red, m * .4); for (const k of ['body', 'ear0', 'ear1', 'paw0', 'paw1']) { P[k].setColorAt(i, col); P[k].instanceColor.needsUpdate = true } }
    }
    if (helmets.visible) helmets.instanceMatrix.needsUpdate = true
    for (const { q: s, g } of dressed) { if (!(g.visible = !!s)) continue; P.body.getMatrixAt(s.i, g.matrix); g.matrix.multiply(part.makeScale(1, 1 / .96, 1 / .94)); g.matrixWorldNeedsUpdate = true }
    for (const k in P) P[k].instanceMatrix.needsUpdate = true
    const mad = Math.max(st.mad.a, st.mad.b), texts = mad > .6 ? [[mad > .9 ? 'BOOO!' : 'ZZZ...', '#d9543c']] : st.hot ? [['FINISH IT!', '#d9543c']] : null
    for (const s of signs) { s.rise = (s.rise || 0) + ((texts ? 1 : 0) - (s.rise || 0)) * cl(dt * 9); s.g.visible = s.rise > .03; const want = texts ? texts[0].join() : s.text; if (texts && s.text !== want) { s.turn -= dt * 7; if (s.text === null || s.turn <= 0) { s.text = want; paint(s, ...texts[0]); s.turn = 0 } } else s.turn = Math.min(1, s.turn + dt * 7); s.g.position.set(s.at[0], s.at[1] - 1.6 + s.rise * 1.6, s.at[2]); s.g.scale.set(Math.max(.02, s.turn), 1, 1); s.g.rotation.z = Math.sin(clock * (2 + mad * 4) + s.i) * (.06 + mad * .08) }
  }
  return {
    seats, update,
    /** Everybody takes the seats of this arena. Heights are those of the seat, so nobody hovers. */
    place(map) {
      const list = map.seats, zero = new T3.Matrix4().makeScale(0, 0, 0), all = [...Object.values(P), helmets]
      seats.forEach((s, i) => { const p = list[i]; s.on = !!p; all.forEach(m => m.setMatrixAt(i, zero)); if (!p) return; s.size = (p.small ? .8 : 1.16) + s.k2 * .12 - (!p.small && s.k > .9 ? .26 : 0); Object.assign(s, { isle: null }, p, { y: p.y + s.size * .3, team: p.x < 0 ? 'a' : 'b', top: p.y, fresh: true, anger: 0, lift: 0 }); s.base.set('#d8c8c0').multiplyScalar(p.row ? .62 : .82) })
      all.forEach(m => m.instanceMatrix.needsUpdate = true); helmets.visible = !!map.glass; const front = seats.filter(s => s.on && !s.row && !s.sleepy).sort((a, b) => a.x - b.x); dressed.forEach((d, n) => d.q = map.glass && n !== 3 ? null : front[Math.floor((n + .5) * front.length / dressed.length)]); signs[0].at = map.sign; signs[0].rise = 0
    }, wave() { waveX = -19 },
    /** A mouse near x that throws what it holds. */
    thrower(x, n) { const near = seats.filter(s => s.on && Math.abs(s.x - x) < 7 && s.z < -6); return near[(n * 11 + 5) % near.length] || seats[0] },
  }
}
