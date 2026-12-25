// The mice in the stands: 117 fans with a favourite, a temper and something to say.
// They only watch. Everything they do follows from what the engine decided, and the same match always gets the same comments.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), COUNT = 117

export function createCrowd({ T3, scene, toon, seeded }) {
  // They are the background of a fight: soft colours in blocks, darker towards the back, plain faces. Only a few carry something to notice.
  // The stands bend around the arena: a long side behind the fight and a wing on either end, so there are faces behind every camera angle.
  const LONG = 12.5, BEND = 4.6, bow = BEND * Math.PI / 2, path = (u, r) => { const side = Math.sign(u) || 1, d = Math.abs(u), R = BEND + r; if (d <= LONG) return [u, -8.4 - r, 0]; const a = Math.min((d - LONG) / BEND, Math.PI / 2), more = Math.max(0, d - LONG - bow); return [side * (LONG + Math.sin(a) * R), -8.4 + BEND - Math.cos(a) * R + more, -side * a] }
  const GAP = 1.56, FUR = ['#cdb9ae', '#c2aeb0', '#b3a2b0'], seats = Array.from({ length: COUNT }, (_, i) => { const row = i % 3, k = seeded(i), k2 = seeded(i + 200), [x, z, turn] = path((Math.floor(i / 3) - (COUNT / 3 - 1) / 2) * GAP + (row % 2 ? GAP / 2 : 0) + (k - .5) * .25, row * 1.3), size = 1.02 + k2 * .26 - (k > .86 ? .3 : 0); return { i, row, x, y: .4 + row * .75 + size * .27, z, turn, k, k2, size, team: x < 0 ? 'a' : 'b', fan: seeded(i + 400) < .3, lift: 0, busy: 0, anger: 0, sleepy: seeded(i + 800) > .965, base: new T3.Color(FUR[Math.floor(k * 3)]).multiplyScalar(.84 - row * .17) } })
  const ball = (r, a = 10, b = 8) => new T3.SphereGeometry(r, a, b), dark = new T3.MeshBasicMaterial({ color: '#1a1022' }), pink = toon('#c98a94'), fur = toon('#fff')
  const slice = new T3.CylinderGeometry(.36, .36, .2, 6, 1, false, -.42, .84); slice.translate(0, 0, -.18); slice.rotateX(1.25)
  const mesh = (g, m, shadow) => { const q = new T3.InstancedMesh(g, m, COUNT); q.frustumCulled = false; q.castShadow = !!shadow; scene.add(q); return q }
  const P = { body: mesh(ball(.5), fur), nose: mesh(ball(.07, 6, 5), pink), mouth: mesh(ball(.13, 8, 6), dark), band: mesh(new T3.TorusGeometry(.485, .05, 5, 18).rotateX(Math.PI / 2), toon('#fff')), cheese: mesh(slice, toon('#ffd23f', { emissive: '#7a4a00', emissiveIntensity: .5 })) }
  for (const s of [0, 1]) Object.assign(P, { ['ear' + s]: mesh(ball(.27), fur), ['inner' + s]: mesh(ball(.17, 8, 6), pink), ['eye' + s]: mesh(ball(.07, 6, 5), dark), ['brow' + s]: mesh(new T3.BoxGeometry(.24, .065, .05), dark), ['paw' + s]: mesh(ball(.14, 7, 5), fur) })
  const stand = new T3.Group(), wood = toon('#4a2f45'); for (let r = 0; r < 3; r++) { // one ribbon per step, bent like the rows
    const top = .75 * (r + 1) - .35 + .0, N = 60, end = COUNT / 6 * GAP + .4, pos = [], ix = []; for (let k = 0; k <= N; k++) { const u = (k / N * 2 - 1) * end, [x0, z0] = path(u, r * 1.3 - .65), [x1, z1] = path(u, r * 1.3 + .65); pos.push(x0, -.35, z0, x0, top, z0, x1, top, z1); if (k < N) { const a = k * 3, b = a + 3; ix.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2) } }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const flat = g.toNonIndexed(); flat.computeVertexNormals(); const m = new T3.Mesh(flat, wood); m.receiveShadow = true; stand.add(m) } scene.add(stand)

  // One in eight dressed up. Small, soft shapes: a bow, a party hat, a flower, round glasses, a beanie, or a little one on the head.
  const soft = (c, g, x, y, z, sx = 1, sy = sx, sz = sx) => { const m = new T3.Mesh(g, toon(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m }, group = (...m) => { const g = new T3.Group(); g.add(...m); scene.add(g); g.matrixAutoUpdate = false; return g }
  const WEAR = [
    () => group(soft('#e58fa6', ball(.13), -.13, .5, .22, 1.1, .8, .5), soft('#e58fa6', ball(.13), .13, .5, .22, 1.1, .8, .5), soft('#c96a84', ball(.07), 0, .5, .26)),
    () => group(soft('#8fb8e0', new T3.ConeGeometry(.2, .46, 12), 0, .68, 0), soft('#f4e3b0', ball(.075), 0, .93, 0)),
    () => group(...[0, 1, 2, 3, 4].map(k => soft('#f3efe6', ball(.075, 7, 5), .25 + Math.cos(k * TAU5) * .1, .47 + Math.sin(k * TAU5) * .1, .24, 1, 1, .6)), soft('#e9c25a', ball(.06), .25, .47, .28)),
    () => group(...[-1, 1].map(k => soft('#3b3046', new T3.TorusGeometry(.13, .022, 5, 18), k * .185, .06, .49)), soft('#3b3046', new T3.BoxGeometry(.11, .025, .025), 0, .07, .51)),
    () => group(soft('#8ab89a', new T3.SphereGeometry(.47, 16, 7, 0, Math.PI * 2, 0, 1.05), 0, .1, 0), soft('#e8efe0', ball(.09), 0, .6, 0)),
    () => group(soft('#d9c8bd', ball(.23), 0, .68, 0), soft('#d9c8bd', ball(.12), -.16, .87, 0, 1, 1, .5), soft('#d9c8bd', ball(.12), .16, .87, 0, 1, 1, .5), ...[-1, 1].map(k => new T3.Mesh(ball(.032, 6, 5), dark)).map((m, k) => (m.position.set((k ? 1 : -1) * .08, .7, .215), m)), soft('#c98a94', ball(.03), 0, .65, .23))]
  const TAU5 = Math.PI * 2 / 5, dressed = seats.filter(q => q.row < 2 && seeded(q.i + 900) < .19 && !q.sleepy).map((q, n) => { q.plain = false; q.fan = false; return { q, g: WEAR[n % WEAR.length]() } })
  // Three fans brought a sign. When the fight gets dull they turn it around.
  const signs = [-6.5, 1.2, 8.2].map((x, i) => {
    const c = document.createElement('canvas'); c.width = 384; c.height = 192; const map = new T3.CanvasTexture(c); map.colorSpace = T3.SRGBColorSpace; const g = new T3.Group(), board = new T3.Mesh(new T3.PlaneGeometry(2, 1), new T3.MeshBasicMaterial({ map })), back = new T3.Mesh(new T3.PlaneGeometry(2.12, 1.12), dark), stick = new T3.Mesh(new T3.CylinderGeometry(.04, .04, 1.2, 5), toon('#8a5a34')); back.position.z = -.02; stick.position.set(0, -.95, -.05); g.add(board, back, stick); scene.add(g)
    const seat = seats.filter(q => q.row === 2).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]; seat.sign = true; return { i, g, c, map, seat, text: null, turn: 1 }
  })
  function paint(s, text, color) {
    const x = s.c.getContext('2d'); x.fillStyle = '#ece0cb'; x.fillRect(0, 0, 384, 192); x.fillStyle = color; x.fillRect(0, 0, 384, 16); x.fillRect(0, 176, 384, 16); x.fillStyle = '#1a1022'; x.textAlign = 'center'; x.textBaseline = 'middle'; let size = 104; do x.font = `italic 900 ${size -= 4}px ui-sans-serif,system-ui,sans-serif`; while (x.measureText(text).width > 350 && size > 24); x.fillText(text, 192, 100); s.map.needsUpdate = true
  }
  let names = { a: 'A', b: 'B' }, colors = { a: '#ff9f1c', b: '#3fa9ff' }, waveX = 99, red = new T3.Color('#ff3b1f'), col = new T3.Color(), key = ''
  const root = new T3.Matrix4(), part = new T3.Matrix4(), out = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), v = new T3.Vector3(), one = new T3.Vector3()
  const put = (m, i, x, y, z, sx = 1, sy = sx, sz = sx, rz = 0) => { part.compose(v.set(x, y, z), q.setFromEuler(e.set(0, 0, rz)), one.set(Math.max(sx, 1e-4), Math.max(sy, 1e-4), Math.max(sz, 1e-4))); m.setMatrixAt(i, out.multiplyMatrices(root, part)) }

  /** st: cheer 0..1.4, fans {a, b} joy of each side, mad {a, b} 0..1, at {a, b} and focus on the x axis, hot, sad: side that lost. */
  function update(dt, clock, st) {
    waveX += dt * 26
    for (const s of seats) {
      const joy = s.sleepy ? 0 : cl(st.cheer * .3 + st.fans[s.team] * .9 - .12, 0, 1.2), anger = cl(Math.max(...['a', 'b'].map(k => st.mad[k] * cl(1.7 - Math.abs(s.x - st.at[k]) / 7.5)))); s.anger += (anger - s.anger) * cl(dt * 7); s.busy = Math.max(0, s.busy - dt)
      const m = s.anger, wave = Math.exp(-(((s.x - waveX) / 1.5) ** 2)), sad = st.sad && s.team === st.sad ? 1 : 0, happy = joy * (1 - m) * (1 - sad), hold = m > .9 && s.k2 > .62 && !s.sign && !s.busy ? 1 : 0; s.lift += ((hold || s.sign ? 1 : cl(happy * 1.5 + wave)) - s.lift) * cl(dt * 14)
      const hop = Math.abs(Math.sin(clock * (5 + s.k * 4) + s.k * 9)) * (.02 + happy * .42) + wave * .55, stomp = Math.abs(Math.sin(clock * 6.2)) * .24 * m * m, shake = m > .9 ? Math.sin(clock * 47 + s.i) * .025 : 0, talk = s.talk > 0 ? (s.talk -= dt, .12 * Math.abs(Math.sin(clock * 15))) : 0
      const y = s.y + Math.max(hop * (1 - m * .8), stomp) + talk, squash = 1 - stomp * .25 - sad * .14; s.top = y
      root.compose(v.set(s.x + shake, y, s.z), q.setFromEuler(e.set(m * .16 - happy * .1 + sad * .25, s.turn * .35 + Math.atan2(st.focus - s.x, -s.z) * .65, Math.sin(clock * 1.3 + s.k * 20) * (.05 + .0))), one.set(2 - squash, squash, 1).multiplyScalar(s.size)); const i = s.i, open = cl(happy * 1.2 + (m > .6 ? .5 + .5 * Math.sin(clock * 9 + s.k * 6) : 0) + talk * 7 + wave)
      const blink = s.sleepy || Math.sin(clock * .9 + s.k * 40) > .994 ? .12 : 1, up = s.lift > .06 ? 1 : 0, cross = m > .5 ? cl(m * 2.4 - 1) : 0
      put(P.body, i, 0, 0, 0, 1, .96, .94); put(P.nose, i, 0, -.03, .475, .9, .7, .8); put(P.mouth, i, 0, -.19, .4, open > .25 ? .3 + open * .5 : 0, .1 + open * .7, .6); put(P.band, i, 0, .25, 0, s.fan ? .95 : 0); put(P.cheese, i, 0, 1.0, .16, hold ? cl(s.lift * 1.2) : 0, undefined, undefined, Math.sin(clock * 6.2 + s.k) * .2)
      for (const h of [0, 1]) { const z = h ? 1 : -1, droop = m * .45 + sad * .7 + (s.sleepy ? .5 : 0); put(P['ear' + h], i, z * (.36 + droop * .08), .42 - droop * .1, -.02, 1, 1 - droop * .25, .5, -z * droop); put(P['inner' + h], i, z * (.37 + droop * .08), .42 - droop * .1, .08, s.row < 2 ? .9 : 0, .9 - droop * .25, .45); put(P['eye' + h], i, z * .185, .055, .445, 1, blink * (sad ? .4 : 1 + happy * .2), .8); put(P['brow' + h], i, z * .18, .19, .455, cross * .8, undefined, undefined, z * .45 * m); put(P['paw' + h], i, z * (.44 - (hold ? .24 : 0)), .05 + s.lift * .62, .2, up) } // paws only show when they go up
      if (Math.abs(m - (s.shown ?? -1)) > .02) { s.shown = m; col.copy(s.base).lerp(red, m * .34); for (const k of ['body', 'ear0', 'ear1', 'paw0', 'paw1']) { P[k].setColorAt(i, col); P[k].instanceColor.needsUpdate = true } }
    }
    for (const { q: s, g } of dressed) { P.body.getMatrixAt(s.i, g.matrix); g.matrix.multiply(part.makeScale(1, 1 / .96, 1 / .94)); g.matrixWorldNeedsUpdate = true }
    for (const k in P) P[k].instanceMatrix.needsUpdate = true
    const mad = Math.max(st.mad.a, st.mad.b), texts = mad > .6 ? [['ZZZ...', '#d9543c'], ['BOOO!', '#d9543c'], ['HIT IT!', '#d9543c']] : [[`GO ${names.a}!`, colors.a], st.hot ? ['FINISH IT!', '#d9543c'] : ['K.O. PLZ', '#e0b84a'], [`GO ${names.b}!`, colors.b]]
    for (const s of signs) { const want = texts[s.i].join(); if (s.text !== want) { s.turn -= dt * 7; if (s.text === null || s.turn <= 0) { s.text = want; paint(s, ...texts[s.i]); s.turn = 0 } } else s.turn = Math.min(1, s.turn + dt * 7); s.g.position.set(s.seat.x, s.seat.top + 1.95, s.seat.z + .1); s.g.rotation.y = s.seat.turn * .5; s.g.scale.set(Math.max(.02, s.turn), 1, 1); s.g.rotation.z = Math.sin(clock * (2 + mad * 4) + s.i) * (.06 + mad * .08) }
  }
  return {
    seats, update, wave() { waveX = -19 },
    dress(n, c) { const k = JSON.stringify([n, c]); if (k === key) return; key = k; const cut = x => x.length > 11 ? x.slice(0, 10).trim() + '…' : x; names = { a: cut(n.a), b: cut(n.b) }; colors = c; for (const s of seats) P.band.setColorAt(s.i, col.set(c[s.team]).lerp(s.base, .3)); P.band.instanceColor.needsUpdate = true; signs.forEach(s => s.text = s.text === null ? null : '') },
    /** A mouse near x that throws what it holds. */
    thrower(x, n) { const near = seats.filter(s => !s.sign && Math.abs(s.x - x) < 6.5 && s.z < -7); return near[(n * 11 + 5) % near.length] || seats[0] },
  }
}

/** What a mouse could say about the beat that just happened. Returns the best fitting lines with their weight: 1 is always worth saying. */
export function remarks({ r, i, n, move, mood, pick }) {
  const out = [], say = (w, side, ...lines) => out.push({ w, side, text: pick(lines) })
  if (i < 0) { say(.8, null, 'Ooh, it starts!', "I'm just here for the snacks.", `My money is on ${n.a}!`, `${n.b} looks ready!`, 'Down in front!', 'Shhh! They woke up!'); return out }
  const b = r.beats[i]; if (!b) return out
  if (i === r.beats.length - 1) { if (r.ko) say(1, r.winner, 'DID YOU SEE THAT?!', 'KO! KO! KO!', 'Best seat in the house!', "I'm never washing this ear!"); else say(1, null, "That's it?!", 'Who even won?', 'My babysitter was cheaper!'); return out }
  for (const s of ['a', 'b']) {
    const o = s === 'a' ? 'b' : 'a', e = b[s], v = b[o], N = n[s], O = n[o], m = mood[s], two = r.beats.slice(Math.max(0, i - 2), i).filter(x => x[s].move === e.move).length === 2
    if (e.boo) { say(1, null, 'Bullseye!', 'That was my lunch. Worth it.', 'Now DO something!', 'We did warn you!', 'I never miss!'); continue }
    if (m.level === 3) { say(1, null, 'Ready... aim...', `Last chance, ${N}!`, "Don't make me throw this!", 'My arm is getting tired!', 'We are SO ready!'); continue }
    if (m.level === 2) { say(.95, null, 'BORING!', 'My nap was better!', 'I skipped dinner for this!', 'Is this a staring contest?', ...(e.move === 'charge' || e.move === 'rest' ? ['We get it, you glow!', 'Less glowing, more punching!'] : e.move === 'nibble' ? ['Stop snacking, start smacking!'] : e.move === 'block' ? ['Nice wall. Now hit something!'] : e.move === 'fly' ? ['Land the plane!'] : ['dash', 'sidestep', 'dodge', 'retreat'].includes(e.move) ? ["It's a fight, not a jog!"] : [])); continue }
    if (e.limit) say(.9, s, 'Uh oh. UH OH.', `${N} is glowing. Run!`, 'Is it hot in here?')
    if (e.hp > 0 && e.hp <= 15 && v.dmg) say(.85, s, `${N} can barely stand!`, `Hang in there, ${N}!`, "I can't look!")
    if (v.splat || e.splat) say(.7, null, 'Mind the wall!', 'Who will pay for that wall?')
    if (e.result === 'hit') {
      if (e.dmg >= 24) say(.9, s, 'OOOF!', "That's gotta hurt!", 'I felt that in my tail!', 'Somebody call a vet!', 'Again! Again!')
      const L = { uppercut: ['To the moon!', 'Bye bye!', 'Check the ceiling!'], sweep: ['Mind the ankles!', 'Whoops-a-daisy!'], grab: ['Put them down!', 'Free flight!'], fondue: ["That's one hot dip!", 'Bit warm in here!'], jab: ['So many fists!', 'I counted ten!'], jump_kick: ['Special delivery!', 'Boot to the snoot!'], kick: ['Foot, meet tummy!', 'What a kick!'], cheese_throw: ['Hey, throwing is OUR job!'], scrap: [`Is ${N} making this up?`, 'Improv night!'] }[e.move]; if (L) say(e.dmg >= 14 ? .6 : .35, s, ...L); if (e.flank) say(.5, s, 'Behind you! ...too late.')
    }
    if (v.result === 'hit' && e.result === 'hit' && s === 'a') say(.6, null, "They're BOTH losing!", 'Ow. And ow.')
    if (e.result === 'whiff') say(e.move === 'fondue' ? .95 : .45, o, ...(e.move === 'fondue' ? ['You missed. With a LASER.', 'So much fondue, wasted!'] : ['The air never stood a chance.', `${O} is over THERE!`, 'Swing and a miss!']))
    if (e.result === 'parry') say(.8, s, 'Return to sender!', 'NOPE!', 'Uno reverse!'); if (e.result === 'dodged') say(.45, o, 'Where did they go?!', 'Now you see me...')
    if (e.result === 'blocked') say(.3, o, `Good block, ${O}!`, 'Knock knock!'); if (e.result === 'healed') say(.6, null, 'Hey, share that!', 'Is that MY lunch?'); if (e.result === 'interrupted') say(.7, null, 'Nooo, the snack!', 'So rude!')
    if (e.stunned && e.hp > 0) say(.35, o, 'Five more minutes...', 'Count the birdies!'); if (two && e.move !== 'stunned') say(.4, null, `${move(e.move)}? AGAIN?`, 'We have seen that one!'); if (e.move === 'fly' && e.air) say(.35, s, 'No fair, I want wings!'); if (e.move === 'charge') say(.25, s, "They're glowing. Do we worry?")
  }
  if (i === 11) say(.9, null, "Here we go!", 'Finish it! FINISH IT!', 'This is the good part!'); if (i === 15) say(1, null, 'OVERTIME?! I have work tomorrow!', 'More fight, same price!')
  return out.sort((x, y) => y.w - x.w)
}
