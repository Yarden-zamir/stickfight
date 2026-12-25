// The 3D fight. The engine on the server decides everything; this file only replays its beats.
const V = new URL(import.meta.url).search
const T3 = await import('./vendor/three.js' + V), { createSound } = await import('./sound.js' + V), { makeBoard, exits, ARROW } = await import('./board.js' + V), { NAMES, KIND, title, icon, dress: dressIcons, makeRules, tips } = await import('./rules.js' + V), { compose, dice, sec, SPAN } = await import('./score.js' + V), { createCrowd, remarks } = await import('./crowd.js' + V)
const $ = s => document.getElementById(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = t => t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) ** 3, rnd = (a = 1, b = 0) => b + Math.random() * (a - b)
const V3 = (x = 0, y = 0, z = 0) => new T3.Vector3(x, y, z), hot = (c, k) => new T3.Color(c).multiplyScalar(k)
const TILE = 1.6, X = t => (t - 6) * TILE, U = .0188, SIDES = ['a', 'b'], other = s => s === 'a' ? 'b' : 'a'
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const HEFT = { jab: .2, scrap: .4, sweep: .35, kick: .55, jump_kick: .65, uppercut: .9, grab: .7 } // how heavy a swing sounds, whatever comes of it
const GOLD = '#ffd23f', MELEE = ['scrap', 'jab', 'kick', 'jump_kick', 'uppercut', 'sweep', 'grab'], TOUCH = ['hit', 'blocked', 'parried']
const LZ = 2.3, FLY = 3.3, PIV = 1.5 // lane width, flying height, height of the hips that spins and flips turn around
const WORDS = ['BRIE-TAL!', 'GOUDA HIT!', 'CHEDDARED!', 'FETA-LITY!', 'GRATED!', 'CURDLED!', 'SHREDDED!', 'MELTDOWN!']
const SCENES = [
  { name: 'Cheese Cellar', sky: ['#170a26', '#a8431f', '#ff9f45'], ground: '#7a4a2a', spot: '#54301b', kind: 'cheese', fog: '#7a3320', sun: '#ffc27a', fill: '#6a3a8a' },
  { name: 'Rooftop', sky: ['#050a24', '#2a3f9a', '#ff5f9e'], ground: '#3b4266', spot: '#262b47', kind: 'tiles', fog: '#26307a', sun: '#a9c4ff', fill: '#ff4f9a' },
  { name: 'Dojo', sky: ['#1f6fd1', '#8fd0ff', '#ffffff'], ground: '#e2d3b0', spot: '#a8946c', kind: 'tiles', fog: '#a9d8ff', sun: '#fff1cf', fill: '#6fa8ff' },
  { name: 'Mouse Hole', sky: ['#0e5a45', '#5fd38b', '#e9ffb0'], ground: '#2c7f8f', spot: '#1d5f70', kind: 'cheese', fog: '#6fd39a', sun: '#f4ffc4', fill: '#2fb38a' },
  { name: 'Cheese Moon', sky: ['#020208', '#120d33', '#3a2f85'], ground: '#d6b144', spot: '#a07c1e', kind: 'cheese', fog: '#1a1440', sun: '#fff6d8', fill: '#5b4bff' },
  { name: 'Fondue Volcano', sky: ['#120202', '#7a1606', '#ff7a1a'], ground: '#3a201c', spot: '#ff7a10', kind: 'cracks', fog: '#6b1607', sun: '#ff9a52', fill: '#ff3a10' }]
// Pose angles in degrees: 0 hangs down, positive swings toward the opponent.
// [lean, lift, frontArm, frontElbow, backArm, backElbow, frontLeg, frontKnee, backLeg, backKnee]
const S = {
  idle: [10, -8, 34, 104, 10, 118, 34, -34, -30, -20], hover: [16, 8, 38, 62, -38, 58, 18, -46, -22, -40], face: [4, -4, 30, 96, 44, 84, 26, -14, -26, -10],
  hurt: [-30, 2, 20, 40, -50, 50, 40, -30, -8, -46], gut: [38, -14, 30, 30, -10, 40, 20, -50, -30, -40], fly: [-58, 40, -60, -20, -95, -10, 50, -40, 5, -60], down: [-86, -64, 82, 8, -98, -14, 86, 4, 132, -98], sprawl: [-85, -64, 88, 4, -98, 10, 136, -104, 80, 10], flop: [-74, -64, 100, -6, -104, 10, 154, -30, 132, -44], plant: [112, -30, -66, -30, -88, 8, 18, -104, -6, -86], dizzy: [22, -14, 12, 8, -6, 10, 24, -34, -16, -34], situp: [-34, -60, 70, 10, -62, 14, 70, -62, 52, -84], kneel: [30, -44, 52, 26, 16, 40, 80, -98, -8, -88], crouch: [34, -34, 30, 60, -10, 80, 62, -84, -14, -62], burn: [26, -16, 120, 40, 96, 60, 44, -50, -40, -20],
  jab: [9, 4, 98, 0, 16, 124, 26, -16, -30, -4], jab2: [11, 4, 18, 124, 98, 0, 26, -16, -30, -4], jab0: [-8, -10, 6, 130, -20, 120, 30, -34, -28, -22],
  kick: [-28, 6, 30, 60, -60, 40, 100, 0, -4, -8], kick0: [10, -14, 60, 80, -30, 90, 20, -70, -20, -30],
  jump_kick: [-36, 20, 30, 40, -80, 20, 94, 0, 30, -118], jump_kick0: [30, -34, -50, 30, -60, 20, 60, -100, -10, -70],
  uppercut: [-8, 16, 142, 14, -40, 50, 60, -90, -16, -14], uppercut0: [42, -40, -36, 60, 10, 90, 66, -88, -20, -66],
  sweep: [-38, -52, -50, 0, -100, 0, 86, 0, 60, -120], sweep0: [26, -44, 40, 60, -20, 60, 50, -100, 0, -90],
  grab: [30, -8, 96, -6, 84, -4, 48, -38, -38, -4], grab0: [2, -10, -20, 60, -30, 60, 26, -36, -24, -24], toss: [-24, -4, 168, 6, 158, 10, 30, -24, -30, -14],
  cheese_throw: [26, -8, 90, 0, -60, 30, 46, -36, -40, -4], cheese_throw2: [22, -8, -40, 40, 90, 0, 46, -36, -40, -4], cheese_throw0: [-16, -10, -70, -40, -86, -30, 24, -26, -34, -18],
  fondue: [20, -20, 92, -2, 86, 0, 54, -52, -44, -8], fondue0: [18, -28, -50, 70, -64, 84, 56, -64, -38, -26],
  block: [16, -20, 74, 100, 58, 112, 44, -52, -38, -20], parry: [16, -18, 118, 40, -70, 50, 52, -48, -46, -10], parry1: [-4, -8, 70, 110, 40, 120, 30, -34, -30, -20], dodge: [-20, 0, 60, 110, 40, 110, 80, -120, 60, -120],
  dash: [54, 6, -80, 10, -104, 6, 70, -92, -46, -30], sidestep: [22, -22, 60, 70, -50, 50, 50, -70, -40, -40], fly0: [30, -36, -40, 20, -60, 20, 50, -84, -20, -74], rise: [-4, 14, 10, 14, -10, 14, 12, -26, -10, -30],
  charge: [-10, -22, 40, 96, -58, 80, 48, -52, -46, -16], charge0: [30, -34, 20, 120, 0, 120, 56, -74, -36, -54], nibble: [2, -10, 118, 118, 30, 70, 26, -28, -26, -18],
  win: [-6, 4, 172, 4, -30, 60, 22, -8, -22, -8], sad: [36, -26, 8, 4, 2, 4, 34, -60, -14, -46]
}
// Blows fold a body around the place they land. trip, launch and fly are the three ways to leave the ground.
Object.assign(S, { chin: [-3, 4, 10, 40, -30, 40, 24, -26, -14, -34], reel: [-7, -8, 34, 46, 2, 60, 34, -30, -18, -38], fold: [26, -18, 44, 62, 28, 72, 40, -48, -14, -46], low: [34, -20, 74, 4, 16, 112, 52, -56, -42, -14], low2: [38, -20, 20, 112, 72, 4, 52, -56, -42, -14], cross: [15, 2, -14, 100, 100, 0, 32, -20, -36, -4], hook: [8, 4, 100, -26, 8, 122, 28, -18, -34, -6], stagger: [-9, -10, 60, 30, -46, 40, 48, -40, -34, -30], gut: [30, -10, 74, 16, 52, 24, 34, -30, -12, -40], hurt: [-26, -2, -34, 40, -62, 50, 40, -26, -14, -40], launch: [-40, 22, -40, -24, -96, -10, 30, -46, -12, -58], trip: [-34, -14, -70, 20, 66, 30, 78, 6, 56, 14], fly: [-24, 34, 92, 6, 100, 8, 82, -16, 62, -30], brace: [2, -24, 70, 96, 54, 108, 50, -56, -44, -10], lunge: [44, -16, -46, 30, -84, 14, 78, -58, -52, -14], win2: [-6, 4, 172, 4, 150, 8, 22, -8, -22, -8] })
// How far the spine curls: positive folds forward, negative arches back.
const BEND = { chin: -10, reel: -16, fold: 48, low: 30, low2: 30, cross: 2, hook: 2, stagger: -12, sprawl: -20, flop: -24, plant: 20, dizzy: 40, idle: 10, hover: 14, gut: 58, hurt: -40, launch: -52, fly: 56, trip: -20, down: -10, situp: 34, kneel: 30, crouch: 30, block: 26, brace: 34, jab: 2, jab2: 2, scrap: 16, jab0: -10, kick: -26, kick0: 26, jump_kick: -22, jump_kick0: 40, uppercut: -34, uppercut0: 48, scrap0: 40, sweep: -14, sweep0: 40, grab: 18, grab0: -14, toss: -38, cheese_throw: 14, cheese_throw0: -28, cheese_throw2: 12, fondue: 16, fondue0: 34, charge: -16, charge0: 44, sidestep: 24, dash: -14, lunge: -16, dodge: -20, sad: 40, win: -18, win2: -20, burn: 24, parry: 14, parry1: -8, fly0: 40, rise: -14, nibble: 6 }
// How far limbs open sideways, in degrees. Only bodies on the floor need it: that is what makes them lie instead of lean.
const SPLAY = { down: 64, sprawl: 72, flop: 52, plant: 30, situp: 26 }
const posed = (n, tw = 0) => [...S[n], tw, BEND[n] || 0, SPLAY[n] || 0]
S.scrap = S.jab2; S.scrap0 = S.uppercut0 || S.jab0; S.rest = S.charge; S.retreat = S.dodge
// Shoulders turn into each blow: degrees around the spine, wind-up then strike.
const TWIST = { jab: [-30, 38], scrap: [60, -55], kick: [50, -40], jump_kick: [-20, 30], uppercut: [-45, 50], sweep: [40, -30], grab: [-20, 0], cheese_throw: [-40, 30], fondue: [-55, 10], parry: [-30, 45], block: [10, 10] }
const NOISE = `float h(vec2 p){p=mod(p,256.);p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+7.1;a*=.5;}return v;}`
const VUV = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'

export function arena(mid, get) {
  const sound = createSound(), cv = $('cv'), stage = $('stage')
  let renderer
  try { renderer = new T3.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }) } catch { $('msg').innerHTML = '<b>This browser has no 3D support</b><span>The decks below still update live.</span>' }
  /* ---------- stage ---------- */
  const scene = new T3.Scene(), camera = new T3.PerspectiveCamera(38, 2, .1, 260), clockU = { value: 0 }
  scene.fog = new T3.Fog('#000', 24, 95)
  const sun = new T3.DirectionalLight('#fff', 2.6), hemi = new T3.HemisphereLight('#fff', '#333', 1.5), flashLight = new T3.PointLight(GOLD, 0, 30, 1.4)
  sun.position.set(-7, 15, 10); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0008
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -6, far: 45 }); scene.add(sun, hemi, flashLight)
  const skyU = { t: clockU, top: { value: new T3.Color() }, mid: { value: new T3.Color() }, low: { value: new T3.Color() }, dark: { value: 0 }, stars: { value: 0 } }
  const sky = new T3.Mesh(new T3.SphereGeometry(180, 32, 20), new T3.ShaderMaterial({
    side: T3.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float t,dark,stars;uniform vec3 top,mid,low;${NOISE}
    void main(){float y=max(d.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.16,y));c=mix(c,top,smoothstep(.12,.6,y));
    vec2 q=vec2(atan(d.x,-d.z)*3.,y*9.);float k=fbm(q*vec2(1.,1.6)+vec2(t*(.03+dark*.5),0.));c=mix(c,mix(low,vec3(1.),.35),smoothstep(.52,.8,k)*(1.-stars)*.7*(1.-smoothstep(.3,.75,y)));
    float s=h(floor(d.xy*170.)+floor(d.z*90.));c+=stars*step(.9965,s)*(.6+.4*sin(t*3.+s*900.))*1.6;
    float storm=fbm(q*1.4+vec2(t*.9,t*.2));c=mix(c,vec3(.03,.02,.07)+vec3(1.,.62,.12)*pow(storm,5.)*2.2,dark*.88);gl_FragColor=vec4(c,1.);}`
  })); scene.add(sky)

  const ramp = new T3.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1); ramp.minFilter = ramp.magFilter = T3.NearestFilter; ramp.needsUpdate = true
  const toon = (color, extra) => new T3.MeshToonMaterial({ color, gradientMap: ramp, ...extra }), glow = (color, k = 2) => new T3.MeshBasicMaterial({ color: hot(color, k), fog: false })
  const INK = new T3.MeshBasicMaterial({ color: '#0c0714', side: T3.BackSide })
  const seeded = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
  function groundTex(s, emissive) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = emissive ? '#000' : s.ground; g.fillRect(0, 0, 512, 512)
    for (let i = 0; i < (emissive ? 0 : 900); i++) { g.fillStyle = i % 2 ? '#00000014' : '#ffffff12'; g.fillRect(rnd(512), rnd(512), rnd(16, 2), rnd(5, 1)) }
    g.fillStyle = g.strokeStyle = s.spot
    if (s.kind === 'cheese') for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(seeded(i) * 440 + 36, seeded(i + 50) * 440 + 36, 6 + seeded(i + 90) * 26, 5 + seeded(i + 90) * 20, 0, 0, TAU); g.fill() }
    if (s.kind === 'tiles') { g.lineWidth = 5; for (let i = 0; i <= 4; i++) { g.strokeRect(i * 128, -4, 128, 520); g.strokeRect(-4, i * 128, 520, 128) } }
    if (s.kind === 'cracks') { g.lineWidth = emissive ? 4 : 9; if (!emissive) g.strokeStyle = '#160807'; for (let i = 0; i < 16; i++) { let x = seeded(i) * 512, y = seeded(i + 30) * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (seeded(i * 9 + k) - .5) * 130; y += (seeded(i * 5 + k + 77) - .5) * 130; g.lineTo(x, y) } g.stroke() } }
    const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(16, 16); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; return t
  }
  const groundGeo = new T3.PlaneGeometry(200, 200, 90, 90); groundGeo.rotateX(-Math.PI / 2)
  { const p = groundGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), far = cl((Math.hypot(x * .7, z) - 13) / 22); p.setY(i, far * (Math.sin(x * .22) * Math.cos(z * .19) * 2.2 + Math.sin(x * .6 + z * .4) * .5)) } groundGeo.computeVertexNormals() }
  const ground = new T3.Mesh(groundGeo, new T3.MeshStandardMaterial({ roughness: .95 })); ground.receiveShadow = true; scene.add(ground)
  // Three lanes, so that a side step reads as a real change of place.
  for (const z of [-1.5, -.5, .5, 1.5]) { const l = new T3.Mesh(new T3.PlaneGeometry(TILE * 12.6, .05), new T3.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: Math.abs(z) > 1 ? .3 : .16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); l.rotation.x = -Math.PI / 2; l.position.set(0, .03, z * LZ); scene.add(l) }

  const holeMat = toon('#c98a08')
  function wheel(r, h, part = 1, body = GOLD) {
    const g = new T3.Group(), shape = new T3.Shape(); if (part < 1) shape.moveTo(0, 0); shape.absarc(0, 0, r, 0, TAU * part, false); if (part < 1) shape.lineTo(0, 0)
    const geo = new T3.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: r * .05, bevelThickness: r * .05, bevelSegments: 2, curveSegments: 28 }); geo.translate(0, 0, -h / 2)
    const m = new T3.Mesh(geo, toon(body, { emissive: '#7a4a00', emissiveIntensity: .5 })), o = new T3.Mesh(geo, INK); o.scale.setScalar(1.05); m.castShadow = true; g.add(m, o)
    for (const [a, d, z] of [[.35, .62, .15], [.9, .3, .1], [2.1, .65, .17], [3.1, .4, .13], [4, .65, .12], [5.1, .55, .18]]) if (a < TAU * part - .1) for (const q of [-1, 1]) { const b = new T3.Mesh(new T3.CircleGeometry(z * r, 14), holeMat); b.position.set(Math.cos(a) * r * d, Math.sin(a) * r * d, q * (h / 2 + r * .055)); if (q < 0) b.rotation.y = Math.PI; g.add(b) }
    return g
  }
  const rockGeo = new T3.DodecahedronGeometry(1, 0)
  function mesa(x, z, r, h, color) { const g = new T3.Group(), m = toon(color); for (let i = 0; i < 4; i++) { const k = new T3.Mesh(new T3.CylinderGeometry(r * (.78 + seeded(x + i) * .34), r * (.9 + seeded(z + i) * .34), h / 4 + .1, 9), m); k.position.y = h / 8 + i * h / 4; k.rotation.y = i * 1.3; g.add(k) } g.position.set(x, -.6, z); return g }
  function props(i) {
    const g = new T3.Group(), add = (...m) => g.add(...m), box = (w, h, d, c, x, y, z) => { const b = new T3.Mesh(new T3.BoxGeometry(w, h, d), c); b.position.set(x, y, z); add(b); return b }
    if (i === 0) for (let k = 0; k < 13; k++) { const x = (k - 6) * 7.5, z = -21 - (k % 3) * 7; for (let q = 0; q < 1 + k % 3; q++) { const w = wheel(3, 1.7, 1, k % 2 ? '#ffc233' : '#ff9f3a'); w.rotation.x = Math.PI / 2; w.position.set(x, 1 + q * 2.1, z); add(w) } if (k % 3 === 0) { const l = new T3.Mesh(new T3.SphereGeometry(.45, 10, 8), glow('#ffa030', 4)); l.position.set(x + 3.7, 6.5, -17); add(l); box(.25, 6.5, .25, toon('#4a2a1a'), x + 3.7, 3.2, -17) } }
    if (i === 1) { const win = [glow('#ffd23f', 1.5), glow('#6ae0ff', 1.6), glow('#ff5fa8', 1.8)]; for (let k = 0; k < 34; k++) { const x = (k - 17) * 5.4, h = 7 + seeded(k) * 25, z = -24 - seeded(k + 9) * 34; box(4.4, h, 4.4, toon('#1a1f45'), x, h / 2 - 4, z); for (let q = 0; q < 6; q++) box(.8, .5, .1, win[(k + q) % 3], x - 1.2 + (q % 2) * 2.3, h - 6 - q * 1.6, z + 2.25) } const m = wheel(8, .5, 1, '#ffe9a0'); m.position.set(26, 33, -90); add(m) }
    if (i === 2) { for (let k = 0; k < 7; k++) add(mesa((k - 3) * 22 + 5, -64 - (k % 2) * 14, 9, 17 + seeded(k) * 18, '#6f9fc0')); const red = toon('#d6402a'), dark = toon('#3a2630'); for (const x of [-13, 13]) { box(1, 9, 1, red, x - 3.4, 4.5, -15); box(1, 9, 1, red, x + 3.4, 4.5, -15); box(10.5, .9, 1.4, dark, x, 9.2, -15); box(8.6, .7, 1, red, x, 7.4, -15) } box(30, 5.5, 8, toon('#f3e6c8'), 0, 2.7, -30); for (let k = 0; k < 3; k++) { const r = new T3.Mesh(new T3.ConeGeometry(21 - k * 6, 4, 4), toon('#2f6f5f')); r.rotation.y = Math.PI / 4; r.scale.z = .45; r.position.set(0, 7 + k * 4, -30); add(r) } }
    if (i === 3) { for (let k = 0; k < 18; k++) { const x = (k - 9) * 7 + seeded(k) * 4, z = -17 - seeded(k + 4) * 30, h = 5 + seeded(k + 2) * 6; const t = new T3.Mesh(new T3.CylinderGeometry(.22, .42, h, 6), toon('#e2c9a0')); t.position.set(x, h / 2, z); const b = new T3.Mesh(new T3.SphereGeometry(1.5 + seeded(k) * 1.2, 14, 10), toon('#2b6fb0')); b.position.set(x, h + 1, z); add(t, b) } const m = new T3.Mesh(new T3.SphereGeometry(17, 28, 16), toon('#3d9f78')); m.position.set(0, -5, -52); const hole = new T3.Mesh(new T3.CircleGeometry(6, 28), new T3.MeshBasicMaterial({ color: '#06231c' })); hole.position.set(0, 3, -34.8); add(m, hole) }
    if (i === 4) { const p = wheel(17, 3); p.position.set(-20, 31, -100); p.rotation.set(.35, .5, 0); add(p); for (let k = 0; k < 10; k++) { const r = new T3.Mesh(new T3.TorusGeometry(2 + seeded(k) * 3, .7, 6, 20), toon('#c39a30')); r.rotation.x = Math.PI / 2; r.position.set((k - 5) * 11, .1, -20 - seeded(k + 5) * 26); add(r) } }
    if (i === 5) { const v = new T3.Mesh(new T3.CylinderGeometry(6, 36, 32, 14, 3), toon('#33140f')); v.position.set(0, 14, -78); const lava = new T3.Mesh(new T3.CylinderGeometry(6.2, 9, 5, 14), glow('#ff8a1a', 3.2)); lava.position.set(0, 28.3, -78); add(v, lava); for (let k = 0; k < 10; k++) { const p = new T3.Mesh(new T3.CircleGeometry(2 + seeded(k) * 3, 18), glow('#ff7a10', 2.4)); p.rotation.x = -Math.PI / 2; p.scale.x = 2; p.position.set((k - 5) * 11, .75, -24 - seeded(k) * 18); add(p) } }
    if (i === 0 || i === 3 || i === 5 || i === 4) for (let k = 0; k < 9; k++) add(mesa((k - 4) * 21 + seeded(k + i) * 8, -46 - seeded(k * 3 + i) * 26, 5 + seeded(k) * 4, 11 + seeded(k + i * 7) * 19, ['#a8572c', 0, 0, '#2f8f6a', '#b38f2a', '#4a1f18'][i]))
    // Cliffs at both ends of the arena: this is the wall that fighters splat into.
    for (const q of [-1, 1]) for (let k = 0; k < 5; k++) { const r = new T3.Mesh(rockGeo, toon(SCENES[i].spot === '#ff7a10' ? '#57302a' : SCENES[i].ground)); r.scale.set(.5 + seeded(k + i) * .5, .3 + seeded(k * 2 + i) * .45, .6); r.position.set(q * (12.6 + seeded(k) * .9), .12, -5 + k * 1.7) /* low, so the side stands stay in view */; r.rotation.set(k, k * 2, 0); r.castShadow = true; add(r) }
    dressUp(i, g, add, box); scene.add(g); return g
  }
  // What makes each arena its own place. Everything stands behind the crowd or above it, moves slowly, and never crosses the fight.
  const alive = []
  function sign(text, color, w = 9, h = 2.6) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 148; const g = c.getContext('2d'); g.font = 'italic 900 104px ui-sans-serif,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = color; g.lineWidth = 16; g.shadowColor = color; g.shadowBlur = 22; g.strokeText(text, 256, 78, 480); g.shadowBlur = 0; g.fillStyle = '#fff'; g.fillText(text, 256, 78, 480)
    const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; return new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false }))
  }
  function dressUp(i, g, add, box) {
    const cyl = (a, b, h, c, x, y, z, n = 10) => { const m = new T3.Mesh(new T3.CylinderGeometry(a, b, h, n), c); m.position.set(x, y, z); add(m); return m }, ball = (r, c, x, y, z) => { const m = new T3.Mesh(new T3.SphereGeometry(r, 14, 10), c); m.position.set(x, y, z); add(m); return m }, live = fn => (alive[i] = alive[i] || []).push(fn)
    if (i === 0) { // Lanterns on sagging ropes, barrels, and a wheel being rolled along the back.
      const rope = toon('#2a160c'); for (let k = 0; k < 7; k++) { const x = (k - 3) * 5.2, y = 8.4 - Math.abs(k - 3) % 2 * .9, l = new T3.Group(); const lamp = new T3.Mesh(new T3.CylinderGeometry(.42, .55, .95, 8), glow('#ffb347', 2.4)), cap = new T3.Mesh(new T3.ConeGeometry(.62, .4, 8), rope), cord = new T3.Mesh(new T3.CylinderGeometry(.03, .03, 5, 4), rope); lamp.position.y = -2.6; cap.position.y = -1.95; l.add(lamp, cap, cord); l.position.set(x, y + 2.4, -13.5); add(l); live(t => l.rotation.z = Math.sin(t * .9 + k * 1.7) * .09) }
      for (let k = 0; k < 6; k++) { const x = (k < 3 ? -1 : 1) * (15.5 + (k % 3) * 2.3); cyl(1, .85, 2.3, toon('#7b4522'), x, 1.1, -13.5 - (k % 2), 12); for (const y of [.5, 1.7]) cyl(1.03, 1.03, .16, toon('#2b1a12'), x, y, -13.5 - (k % 2), 12) }
      const w = wheel(2.4, 1); add(w); live(t => { const x = ((t * 1.6) % 60) - 30; w.position.set(x, 2.3, -17.5); w.rotation.z = -x / 2.4 })
    }
    if (i === 1) { // Neon, searchlights and traffic in the sky.
      const a = sign('FROMAGE', '#ff3d8f', 12, 3.5), b = sign('24H FONDUE', '#29d3ff', 9.5, 2.7); a.position.set(-10.5, 10.4, -19); b.position.set(12, 8.6, -18.5); add(a, b); box(12.8, 4.2, .4, toon('#0e1230'), -10.5, 10.4, -19.5); box(10.2, 3.3, .4, toon('#0e1230'), 12, 8.6, -19); live(t => { a.material.opacity = .86 + .14 * Math.sin(t * 1.3); b.material.opacity = .86 + .14 * Math.sin(t * 1.1 + 2) })
      for (const q of [-1, 1]) { const beam = new T3.Mesh(new T3.CylinderGeometry(3.2, .25, 46, 14, 1, true).translate(0, 23, 0), new T3.MeshBasicMaterial({ color: hot('#9fc4ff', .5), transparent: true, opacity: .1, depthWrite: false, side: T3.DoubleSide, blending: T3.AdditiveBlending, fog: false })); beam.position.set(q * 24, 0, -40); add(beam); live(t => beam.rotation.set(-.2, 0, q * -.3 + Math.sin(t * .22 + q) * .34)) }
      for (let k = 0; k < 7; k++) { const c = new T3.Group(), d = k % 2 ? 1 : -1, y = 14 + (k * 2.3) % 9, z = -30 - k * 3, v = 5 + k % 3 * 2; const b1 = new T3.Mesh(new T3.BoxGeometry(1.5, .3, .6), toon('#20264f')), l1 = new T3.Mesh(new T3.SphereGeometry(.2, 6, 5), glow('#fff2b0', 3)), l2 = new T3.Mesh(new T3.SphereGeometry(.17, 6, 5), glow('#ff3d5c', 3)); l1.position.x = d * .8; l2.position.x = -d * .8; c.add(b1, l1, l2); add(c); live(t => c.position.set(d * (((t * v + k * 17) % 90) - 45), y + Math.sin(t + k) * .3, z)) }
      box(1.1, 3, 1.1, toon('#4a5180'), -19, 1.5, -14); box(3.4, 1.8, 2.4, toon('#4a5180'), 18, .9, -14); cyl(1.6, 1.6, 3, toon('#3c4270'), 22, 5, -15, 14)
    }
    if (i === 2) { // Cherry trees, banners in the wind and a gong.
      for (const q of [-1, 1]) { const x = q * 18.5; cyl(.35, .6, 5.4, toon('#5b3a30'), x, 2.7, -13.8, 7); for (let k = 0; k < 6; k++) { const b = ball(1.5 + seeded(k + 3) * .8, toon(k % 2 ? '#ffb3cc' : '#ff94b8'), x + (seeded(k) - .5) * 4.6, 5.6 + seeded(k + 8) * 2.2, -13.8 + (seeded(k + 5) - .5) * 2.6); live(t => b.position.y += Math.sin(t * .8 + k) * .0016) } }
      for (const x of [-7.6, 7.6]) { const f = sign('🧀', '#c4281c', 2, 2); cyl(.09, .09, 8, toon('#3a2630'), x, 4, -13.2, 6); const geo = new T3.PlaneGeometry(2.1, 5, 6, 10), b = new T3.Mesh(geo, toon('#c4281c', { side: T3.DoubleSide })); b.position.set(x + 1.15, 5.3, -13.2); add(b); f.position.set(x + 1.15, 5.7, -12.85); add(f); const at = geo.attributes.position, home = at.array.slice(); live(t => { for (let n = 0; n < at.count; n++) at.setZ(n, Math.sin(t * 2 + home[n * 3] * 1.3 + home[n * 3 + 1] * .7) * .2 * (home[n * 3] + 1.05)); at.needsUpdate = true }) }
      const gong = new T3.Mesh(new T3.CylinderGeometry(1.5, 1.5, .22, 28).rotateX(Math.PI / 2), toon('#e0a526', { emissive: '#6b4300' })); gong.position.set(0, 4.9, -14.4); add(gong); box(.35, 7, .35, toon('#3a2630'), -2.2, 3.5, -14.6); box(.35, 7, .35, toon('#3a2630'), 2.2, 3.5, -14.6); box(5.6, .4, .6, toon('#d6402a'), 0, 7, -14.6); live(() => gong.rotation.x = Math.sin(clock * 9) * .1 * cl(cheer))
    }
    if (i === 3) { // Giant mushrooms, a cotton reel and a lit hole in the wall.
      for (const [x, z, h, c] of [[-17.5, -14, 5.6, '#ff6a5b'], [-14, -15.5, 3.6, '#ffb84d'], [17, -14, 6.4, '#ff6a5b'], [20.5, -15, 4, '#c78bff'], [13.4, -15.8, 3, '#ffb84d']]) { cyl(.5, .75, h, toon('#fff0d8'), x, h / 2, z, 9); const cap = new T3.Mesh(new T3.SphereGeometry(h * .42, 18, 9, 0, TAU, 0, Math.PI / 2), toon(c)); cap.position.set(x, h - .2, z); add(cap); for (let k = 0; k < 5; k++) { const a = k * 1.3 + x, e = .5 + seeded(k + x) * .6; ball(.28 + seeded(k) * .2, glow('#fff7d0', 1.15), x + Math.cos(a) * Math.sin(e) * h * .42, h - .2 + Math.cos(e) * h * .42, z + Math.abs(Math.sin(a)) * Math.sin(e) * h * .42) } live(t => cap.scale.y = 1 + Math.sin(t * 1.1 + x) * .03) }
      cyl(2, 2, 2.4, toon('#ff5f8f'), -23, 1.9, -17, 20); cyl(2.6, 2.6, .5, toon('#d8a15e'), -23, .45, -17, 20); cyl(2.6, 2.6, .5, toon('#d8a15e'), -23, 3.35, -17, 20); const lit = new T3.Mesh(new T3.CircleGeometry(4.6, 28), glow('#ffd27a', .9)); lit.position.set(0, 2.6, -34.6); add(lit)
    }
    if (i === 4) { // A blue planet, drifting rocks and a curious saucer.
      const e = new T3.Mesh(new T3.SphereGeometry(9, 32, 20), toon('#3f8dff', { emissive: '#0b2a66', fog: false })); e.position.set(34, 27, -95); add(e); for (let k = 0; k < 7; k++) { const c = new T3.Mesh(new T3.SphereGeometry(2 + seeded(k) * 2.4, 12, 8), toon('#6fdc8c', { fog: false })); c.position.set(34 + (seeded(k + 2) - .5) * 12, 27 + (seeded(k + 7) - .5) * 11, -88.5); c.scale.z = .22; add(c) } live(t => e.rotation.y = t * .04)
      for (let k = 0; k < 12; k++) { const m = new T3.Mesh(rockGeo, toon(k % 3 ? '#8f7a3a' : '#5b5a86')), x = (k - 5.5) * 6.4, y = 11 + seeded(k) * 9, z = -22 - seeded(k + 4) * 14; m.scale.setScalar(.5 + seeded(k + 1) * 1.3); add(m); live(t => { m.position.set(x + Math.sin(t * .09 + k) * 2.2, y + Math.sin(t * .23 + k * 2) * .8, z); m.rotation.set(t * .12 + k, t * .17, 0) }) }
      const u = new T3.Group(), disc = new T3.Mesh(new T3.SphereGeometry(2.1, 22, 10), toon('#aab6d8')), dome = new T3.Mesh(new T3.SphereGeometry(1, 16, 10), toon('#7ff0ff', { emissive: '#1c8fa0' })); disc.scale.y = .26; dome.position.y = .45; u.add(disc, dome); const spots = [0, 1, 2, 3, 4, 5].map(k => { const l = new T3.Mesh(new T3.SphereGeometry(.17, 6, 5), glow('#ffd23f', 2.6)); l.position.set(Math.cos(k * 1.05) * 1.75, -.12, Math.sin(k * 1.05) * 1.75); u.add(l); return l }); add(u); live(t => { u.position.set(Math.sin(t * .16) * 17, 11.4 + Math.sin(t * .7) * .6, -17); u.rotation.set(Math.sin(t * .7) * .1, t * .8, Math.cos(t * .5) * .12) }); void spots
    }
    if (i === 5) { // Lava falls down the cliffs and fondue in the cracks of black rock.
      const fall = { t: clockU }, mat = new T3.ShaderMaterial({ uniforms: fall, fog: false, vertexShader: VUV, fragmentShader: `varying vec2 vUv;uniform float t;${NOISE}void main(){float f=fbm(vec2(vUv.x*5.,vUv.y*7.+t*1.5));vec3 c=mix(vec3(.75,.1,.01),vec3(1.7,.95,.22),smoothstep(.3,.75,f));gl_FragColor=vec4(c*(1.1+.3*sin(t+vUv.y*4.)),1.);}` })
      for (const [x, z, w, h] of [[-21, -24, 4.4, 15], [22, -26, 5.4, 18], [-33, -34, 6, 22]]) { const m = new T3.Mesh(new T3.PlaneGeometry(w, h), mat); m.position.set(x, h / 2 - .5, z); add(m); const q = mesa(x, z - 4.6, w * .95, h + 1.4, '#2b1210'); add(q); const pool = new T3.Mesh(new T3.CircleGeometry(w * 1.2, 22), glow('#ff8a1a', 1.7)); pool.rotation.x = -Math.PI / 2; pool.scale.y = .5; pool.position.set(x, .3, z + 1.4); add(pool) }
      for (let k = 0; k < 9; k++) { const x = (k < 5 ? -1 : 1) * (13.5 + (k % 5) * 2.5), h = 2.5 + seeded(k) * 4; const m = new T3.Mesh(new T3.ConeGeometry(.75 + seeded(k + 2) * .6, h, 5), toon('#1d0e10')); m.position.set(x, h / 2 - .2, -13.6 - seeded(k + 5) * 2.4); m.rotation.set(seeded(k) * .3 - .15, k, seeded(k + 3) * .4 - .2); add(m) }
    }
  }
  // The ring: a dark floor with a lit edge under the lanes, and the fondue that floods in around it during the meltdown.
  const ringFloor = new T3.Mesh(new T3.PlaneGeometry(TILE * 13.4, LZ * 3.5), new T3.MeshStandardMaterial({ color: '#000', transparent: true, opacity: .2, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 })); ringFloor.rotation.x = -Math.PI / 2; ringFloor.position.y = .01; ringFloor.receiveShadow = true; scene.add(ringFloor)
  const edge = new T3.MeshBasicMaterial({ color: '#ffd23f', fog: false }), RX = TILE * 6.7, RZ = LZ * 1.75; for (const [w, d, x, z] of [[RX * 2, .13, 0, RZ], [RX * 2, .13, 0, -RZ], [.13, RZ * 2, RX, 0], [.13, RZ * 2, -RX, 0]]) { const m = new T3.Mesh(new T3.BoxGeometry(w, .07, d), edge); m.position.set(x, .035, z); scene.add(m) }
  for (const x of [-RX, RX]) for (const z of [-RZ, RZ]) { const post = new T3.Mesh(new T3.CylinderGeometry(.17, .24, z > 0 ? .5 : 1.7, 8), toon('#2a1f3a')), lamp = new T3.Mesh(new T3.SphereGeometry(.24, 12, 8), edge); post.position.set(x, z > 0 ? .25 : .85, z); lamp.position.set(x, z > 0 ? .62 : 1.85, z); scene.add(post, lamp) }
  const floodU = { t: clockU, a: { value: 0 } }, floodShape = new T3.Shape([[-60, -40], [60, -40], [60, 24], [-60, 24]].map(q => new T3.Vector2(...q))); floodShape.holes.push(new T3.Path([[-RX, -RZ], [-RX, RZ], [RX, RZ], [RX, -RZ]].map(q => new T3.Vector2(q[0], -q[1]))))
  const flood = new T3.Mesh(new T3.ShapeGeometry(floodShape).rotateX(-Math.PI / 2), new T3.ShaderMaterial({ uniforms: floodU, transparent: true, depthWrite: false, fog: false, vertexShader: 'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 q;uniform float t,a;${NOISE}
    void main(){vec2 d=max(abs(q)-vec2(${RX.toFixed(2)},${RZ.toFixed(2)}),0.);float far=length(d),f=fbm(q*.55+vec2(t*.25,-t*.4)),b=smoothstep(.62,.7,fbm(q*1.1-vec2(t*.3,t*.2)));vec3 c=mix(vec3(.95,.36,.02),vec3(1.35,.95,.28),smoothstep(.3,.72,f))+b*.35;float rise=smoothstep(26.*(1.-a)+1.,26.*(1.-a)-3.,26.-far*1.3);gl_FragColor=vec4(c,a*rise*smoothstep(34.,14.,far)*.95);}` })); flood.position.y = .05; flood.visible = false; scene.add(flood); let melt = 0
  const mice = createCrowd({ T3, scene, toon, seeded }), fans = { a: 0, b: 0 }, temper = { a: 0, b: 0 }

  let worlds = [], sceneI = -1
  function setScene(i) { if (sceneI === i) return; sceneI = i; const s = SCENES[i]; worlds.forEach(w => w && (w.visible = false)); worlds[i] = worlds[i] || props(i); worlds[i].visible = true
    skyU.top.value.set(s.sky[0]); skyU.mid.value.set(s.sky[1]); skyU.low.value.set(s.sky[2]); skyU.stars.value = i === 4 ? 1 : i === 1 ? .5 : 0; scene.fog.color.set(s.fog); sun.color.set(s.sun); hemi.color.set(s.sun); hemi.groundColor.set(s.fill)
    s.tex = s.tex || groundTex(s); ground.material.map = s.tex; if (s.kind === 'cracks') s.em = s.em || groundTex(s, true); ground.material.emissiveMap = s.em || null; ground.material.emissive.set(s.em ? '#ffffff' : '#000'); ground.material.emissiveIntensity = 2.2; ground.material.needsUpdate = true }

  /* ---------- effects ---------- */
  const PN = 2600, pp = Array.from({ length: PN }, () => ({ l: 0 })), pg = new T3.BufferGeometry(), pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 4), pSize = new Float32Array(PN); let pi = 0
  pg.setAttribute('position', new T3.BufferAttribute(pPos, 3)); pg.setAttribute('col', new T3.BufferAttribute(pCol, 4)); pg.setAttribute('size', new T3.BufferAttribute(pSize, 1))
  const scaleU = { value: 600 }, points = new T3.Points(pg, new T3.ShaderMaterial({ uniforms: { s: scaleU }, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, vertexShader: 'attribute vec4 col;attribute float size;uniform float s;varying vec4 c;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(90.,size*s/-m.z);}', fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),1.6);gl_FragColor=vec4(c.rgb*c.a*a*1.7,a*c.a);}' })); points.frustumCulled = false; scene.add(points)
  const tmpC = new T3.Color()
  function spark(p, v, color, size = .3, life = .6, grav = -6, drag = 1.6) { const q = pp[pi++ % PN]; tmpC.set(color); Object.assign(q, { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, r: tmpC.r, g: tmpC.g, b: tmpC.b, s: size, l: life, m: life, grav, drag }) }
  function burst(p, n, colors, pow = 8, o = {}) { if (calm) n = Math.min(n, 12); for (let i = 0; i < n; i++) { const a = rnd(TAU), u = rnd(1, -1), k = Math.sqrt(1 - u * u), v = rnd(pow, pow * .15); spark(p, V3(Math.cos(a) * k * v, u * v + pow * .2, Math.sin(a) * k * v), colors[i % colors.length], rnd(.42, .12) * (o.size || 1), rnd(o.life || .8, .2), o.grav ?? -7) } }
  const pool = (n, make) => { const list = Array.from({ length: n }, () => { const m = make(); m.visible = false; m.frustumCulled = false; scene.add(m); return { m, l: 0 } }); let i = 0; return { list, next: () => list[i++ % n] } }
  const add = (color, o) => new T3.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, fog: false, ...o })
  const rings = pool(16, () => new T3.Mesh(new T3.RingGeometry(.86, 1, 56), add('#fff', { depthTest: false })))
  const orbs = pool(12, () => new T3.Mesh(new T3.SphereGeometry(1, 28, 18), new T3.ShaderMaterial({ transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, uniforms: { c: { value: new T3.Color() }, a: { value: 1 } }, vertexShader: 'varying float f;void main(){vec4 m=modelViewMatrix*vec4(position,1.);f=1.-abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float f;uniform vec3 c;uniform float a;void main(){gl_FragColor=vec4(c*(pow(f,3.2)*1.25+.03)*a,a);}' })))
  function ring(p, color, size, { flat = false, life = .5 } = {}) { const r = rings.next(); Object.assign(r, { l: life, life, size, flat }); r.m.position.copy(p); if (flat) { r.m.position.y = .06; r.m.rotation.set(-Math.PI / 2, 0, 0) } r.c = hot(color, 1.35) }
  // The star of a contact: a spiky flash that faces the camera for a few frames.
  const stars = pool(8, () => new T3.Mesh(new T3.PlaneGeometry(2, 2), new T3.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T3.AdditiveBlending, uniforms: { c: { value: new T3.Color() }, a: { value: 1 }, seed: { value: 0 } }, vertexShader: VUV, fragmentShader: `varying vec2 vUv;uniform vec3 c;uniform float a,seed;void main(){vec2 p=vUv*2.-1.;float r=length(p),q=atan(p.y,p.x),s=pow(.5+.5*cos(q*5.+seed),5.)*.62+pow(.5+.5*cos(q*8.-seed*2.),9.)*.38+.13,e=smoothstep(s,s*.45,r);gl_FragColor=vec4(mix(c,vec3(2.2),smoothstep(.34,.05,r))*e*a,e*a);}` })))
  function star(p, color, size, life = .16) { const r = stars.next(); Object.assign(r, { l: life, life, size }); r.m.position.copy(p); r.m.material.uniforms.c.value.copy(hot(color, 1.7)); r.m.material.uniforms.seed.value = rnd(6) }
  /** Sparks thrown along the blow, each with a short tail, so the direction of the force is visible. */
  function spray(p, d, n, colors, pow) { if (calm) n = Math.min(n, 4); for (let i = 0; i < n; i++) { const v = pow * rnd(1, .35), q = V3(d.x + rnd(.42, -.42), d.y + rnd(.5, -.3), d.z + rnd(.42, -.42)).multiplyScalar(v), z = rnd(.3, .14), l = rnd(.5, .22); for (let k = 0; k < 4; k++) spark(V3(p.x - q.x * k * .011, p.y - q.y * k * .011, p.z - q.z * k * .011), q, colors[i % colors.length], z * (1 - k * .2), l, -9, 2.4) } }
  function orb(p, color, size, life = .45) { const r = orbs.next(); Object.assign(r, { l: life, life, size }); r.m.position.copy(p); r.m.material.uniforms.c.value.copy(hot(color, 1.6)) }
  const RN = 90, rocks = new T3.InstancedMesh(rockGeo, toon('#fff'), RN), rk = Array.from({ length: RN }, () => ({ l: 0 })); let ri2 = 0; rocks.castShadow = true; rocks.frustumCulled = false; scene.add(rocks)
  function debris(p, n, pow = 7) { if (calm) n = Math.min(n, 5); for (let i = 0; i < n; i++) Object.assign(rk[ri2++ % RN], { x: p.x + rnd(.6, -.6), y: Math.max(.1, p.y), z: p.z + rnd(.6, -.6), vx: rnd(pow, -pow) * .7, vy: rnd(pow * 1.3, pow * .4), vz: rnd(pow, -pow) * .6, s: rnd(.26, .06), l: rnd(2.2, 1), a: rnd(6), float: false }) }
  function levitate(x, z = 0) { Object.assign(rk[ri2++ % RN], { x: x + rnd(2.4, -2.4), y: 0, z: z + rnd(1.6, -1.6), vx: 0, vy: rnd(2.2, .8), vz: 0, s: rnd(.16, .05), l: 1, a: rnd(6), float: true }) }
  const craters = pool(10, () => new T3.Mesh(new T3.CircleGeometry(1, 11), new T3.MeshBasicMaterial({ color: '#0b0610', transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })))
  function crater(x, r, z = 0) { const c = craters.next(); c.m.visible = true; c.m.rotation.set(-Math.PI / 2, 0, rnd(6)); c.m.position.set(x, .02, z + rnd(.2, -.2)); c.m.scale.set(r, r * .6, 1) }
  const bolts = new T3.LineSegments(new T3.BufferGeometry().setAttribute('position', new T3.BufferAttribute(new Float32Array(240 * 3), 3)), new T3.LineBasicMaterial({ color: hot('#aee6ff', 4), fog: false })); bolts.frustumCulled = false; scene.add(bolts); let boltN = 0
  function bolt(p, r) { const a = bolts.geometry.attributes.position; let q = V3(p.x + rnd(r, -r) * .6, p.y + rnd(r * 1.7, -r), p.z + rnd(.5, -.2)); for (let i = 0; i < 6 && boltN < 238; i++) { const w = q.clone().add(V3(rnd(.42, -.42), rnd(.5, -.5), rnd(.2, -.2))); a.setXYZ(boltN++, q.x, q.y, q.z); a.setXYZ(boltN++, w.x, w.y, w.z); q = w } }
  const wedges = Array.from({ length: 30 }, () => { const w = wheel(.42, .24, .14); w.visible = false; scene.add(w); return w }); let wn = 0
  function wedge(p, s = 1, rot = 0) { const w = wedges[wn++]; if (!w) return; w.visible = true; w.position.copy(p); w.scale.setScalar(s); w.rotation.set(rot * .7, rot, .3) }
  const beamGeo = new T3.CylinderGeometry(1, 1, 1, 24, 1, true); beamGeo.rotateZ(-Math.PI / 2); beamGeo.translate(.5, 0, 0)
  const beamMat = (U, k) => new T3.ShaderMaterial({ uniforms: { ...U, k: { value: k } }, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, vertexShader: 'varying vec2 vUv;varying vec3 p;void main(){vUv=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vUv;varying vec3 p;uniform float t,a,k;${NOISE}void main(){float f=fbm(vec2(p.x*9.-t*16.,vUv.x*9.));vec3 c=mix(vec3(1.,.42,.03),vec3(1.,.95,.6),clamp(f*1.3+k-.3,0.,1.));gl_FragColor=vec4(c*(.3+k*1.05)*(.35+f)*a,a);}` })
  const BEAM = Object.fromEntries(SIDES.map(s => {
    const beamU = { t: clockU, a: { value: 0 } }, beam = new T3.Group(), beamCore = new T3.Mesh(beamGeo, beamMat(beamU, 1)), beamOut = new T3.Mesh(beamGeo, beamMat(beamU, .25)), beamHead = new T3.Mesh(new T3.SphereGeometry(1, 24, 16), add(hot('#ffb52e', .9), { opacity: .6 })), ball = new T3.Mesh(new T3.SphereGeometry(1, 24, 16), add(hot('#ffd860', 1.7)))
    beam.add(beamCore, beamOut); scene.add(beam, beamHead, ball); return [s, { beamU, beam, beamCore, beamOut, beamHead, ball }]
  })), hideBeams = () => SIDES.forEach(s => { const b = BEAM[s]; b.beam.visible = b.beamHead.visible = b.ball.visible = false }), clash = () => SIDES.every(s => F[s].ev?.move === 'fondue' && F[s].ev.result !== 'stuffed')

  /* ---------- fighters ---------- */
  // The fighters are drawn, not simulated. Every limb is one brush stroke with weight, and the body moves the way key frames do:
  // hold a pose, cross to the next one fast, hold again. There are no springs, so nothing wobbles. Contacts are worked out from the poses.
  const capsule = (r, l) => new T3.CapsuleGeometry(r, l, 4, 10), UP = V3(0, 1, 0), FWD = V3(1, 0, 0), F = { a: {}, b: {} }, CH = 13
  const RAD = 10, SEG = 14, tA = V3(), tN = V3(), tB = V3(), tP = V3()
  // How thick each part is along its length. Drawing and collision read the same numbers.
  const WIDE = { torso: [[0, .175], [.35, .148], [.78, .222], [1, .14]], arm: [[0, .1], [.3, .104], [.55, .088], [.8, .1], [1, .07]], leg: [[0, .165], [.28, .15], [.52, .108], [.72, .125], [1, .08]] }, FIST = .175, FOOT = .165, SKULL = .37
  const girth = (width, u) => { let i = 1; while (i < width.length - 1 && width[i][0] < u) i++; const [a, x] = width[i - 1], [b, y] = width[i], k = cl((u - a) / (b - a)); return x + (y - x) * k * k * (3 - 2 * k) }
  /** A brush stroke: a tube along SEG + 1 points whose width follows a profile. The outline is a second, wider tube seen from inside. */
  function stroke(parent, mat, width, ink = .045) {
    const rows = SEG + 5, make = m => { const g = new T3.BufferGeometry(), n = rows * RAD; g.setAttribute('position', new T3.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new T3.BufferAttribute(new Float32Array(n * 3), 3)); const ix = []; for (let i = 0; i < rows - 1; i++) for (let k = 0; k < RAD; k++) { const a = i * RAD + k, b = i * RAD + (k + 1) % RAD; ix.push(a, b, a + RAD, b, b + RAD, a + RAD) } g.setIndex(ix); const q = new T3.Mesh(g, m); q.frustumCulled = false; parent.add(q); return q }
    const m = make(mat), o = ink ? make(INK) : null; m.castShadow = true
    const w = u => girth(width, u), row = [[-1, .04], [-.72, .7], ...Array.from({ length: SEG + 1 }, () => [0, 1]), [.72, .7], [1, .04]]
    return { m, show(v) { m.visible = v; if (o) o.visible = v }, set(pts, scale = 1) {
      tN.set(0, 0, 1); for (let i = 0; i < rows; i++) {
        const k = cl(i - 2, 0, SEG), a = pts[Math.max(0, k - 1)], b = pts[Math.min(SEG, k + 1)]; tA.copy(b).sub(a); if (tA.lengthSq() < 1e-9) tA.set(0, 1, 0); tA.normalize(); tN.addScaledVector(tA, -tN.dot(tA)); if (tN.lengthSq() < 1e-4) tN.set(tA.y, -tA.x, 0).addScaledVector(tA, 0); tN.normalize(); tB.crossVectors(tA, tN)
        const base = w(k / SEG) * scale; for (const [q, extra] of o ? [[m, 0], [o, ink]] : [[m, 0]]) { const R = base + extra, pos = q.geometry.attributes.position, nor = q.geometry.attributes.normal; tP.copy(pts[k]).addScaledVector(tA, row[i][0] * R); for (let c = 0; c < RAD; c++) { const h = c / RAD * TAU, x = Math.cos(h), y = Math.sin(h), nx = tN.x * x + tB.x * y, ny = tN.y * x + tB.y * y, nz = tN.z * x + tB.z * y, l = R * row[i][1], at = i * RAD + c, t = row[i][0]; pos.setXYZ(at, tP.x + nx * l, tP.y + ny * l, tP.z + nz * l); nor.setXYZ(at, nx * row[i][1] + tA.x * t, ny * row[i][1] + tA.y * t, nz * row[i][1] + tA.z * t) } }
      } for (const q of o ? [m, o] : [m]) { q.geometry.attributes.position.needsUpdate = true; q.geometry.attributes.normal.needsUpdate = true } } }
  }
  const lane = Array.from({ length: SEG + 1 }, () => V3())
  /** Points of a limb: straight at both ends, one soft curve through the joint. soft 1 is a single arc. */
  function arc3(a, b, c, soft) { const A = tP.copy(a).lerp(b, 1 - soft).clone(), C = tP.copy(c).lerp(b, 1 - soft).clone(); for (let i = 0; i <= SEG; i++) { const u = i / SEG, e = (1 - soft) / 2 + .001; if (u < e) lane[i].copy(a).lerp(A, u / e); else if (u > 1 - e) lane[i].copy(C).lerp(c, (u - 1 + e) / e); else { const v = (u - e) / (1 - 2 * e); lane[i].copy(A).multiplyScalar((1 - v) ** 2).addScaledVector(b, 2 * v * (1 - v)).addScaledVector(C, v * v) } } return lane }
  /** The same number of points, evenly spread along any path. */
  function along(list) { const d = [0]; for (let i = 1; i < list.length; i++) d.push(d[i - 1] + list[i].distanceTo(list[i - 1])); const L = d.at(-1) || 1; for (let i = 0, k = 1; i <= SEG; i++) { const x = L * i / SEG; while (k < list.length - 1 && d[k] < x) k++; lane[i].copy(list[k - 1]).lerp(list[k], cl((x - d[k - 1]) / ((d[k] - d[k - 1]) || 1))) } return lane }
  for (const s of SIDES) {
    const f = F[s], g = f.g = new T3.Group(), body = f.body = new T3.Group(), rig = f.rig = new T3.Group(); f.face = s === 'a' ? 1 : -1; f.side = s; scene.add(g); g.add(body); body.add(rig); body.position.y = PIV; rig.position.y = -PIV; body.rotation.order = 'YXZ'
    f.skin = toon('#fff'); f.gi = toon('#fff'); f.skinE = new T3.Color(0); f.giE = new T3.Color(0); f.hairM = toon('#15101f', { emissive: '#000' }); f.white = toon('#f6efe0')
    const part = (geo, mat, grow = 1) => { const m = new T3.Mesh(geo, mat), o = new T3.Mesh(geo, INK); m.castShadow = true; geo.computeBoundingSphere(); const k = geo.boundingSphere.radius; o.scale.setScalar(1 + .05 / Math.max(.18, k) * grow); m.add(o); rig.add(m); return m }
    f.ink = { torso: stroke(rig, f.gi, WIDE.torso), yoke: stroke(rig, f.gi, [[0, .15], [.5, .15], [1, .15]]), arm1: stroke(rig, f.skin, WIDE.arm), arm2: stroke(rig, f.skin, WIDE.arm), leg1: stroke(rig, f.gi, WIDE.leg), leg2: stroke(rig, f.gi, WIDE.leg) }
    f.smearM = new T3.MeshBasicMaterial({ transparent: true, opacity: .85, depthWrite: false, fog: false }); f.smear = stroke(scene, f.smearM, [[0, .01], [.55, .07], [.92, .17], [1, .15]], 0); f.smear.m.castShadow = false; f.smear.show(false); f.trail = []
    f.balls = [['h1', .175, f.white], ['h2', .175, f.white], ['f1', .165, f.white], ['f2', .165, f.white]].map(([j, r, m]) => ({ j, m: part(new T3.SphereGeometry(r, 14, 10), m) }))
    f.balls.forEach(b => b.j[0] === 'f' && b.m.scale.set(1.62, .8, 1.12))
    f.head = new T3.Group(); rig.add(f.head)
    const skull = part(new T3.SphereGeometry(.37, 22, 16), f.skin); rig.remove(skull); f.head.add(skull)
    f.eyes = [-1, 1].map(z => { const e = new T3.Mesh(new T3.SphereGeometry(.085, 10, 8), new T3.MeshBasicMaterial({ color: '#0c0714' })); e.scale.set(.5, 1, .8); e.position.set(.33, .04, z * .14); const b = new T3.Mesh(new T3.BoxGeometry(.05, .05, .2), INK.clone()); b.material.side = T3.FrontSide; b.position.set(.35, .15, z * .15); b.rotation.x = z * .5; f.head.add(e, b); return e })
    f.cross = [-1, 1].map(z => { const x = new T3.Group(); for (const q of [-1, 1]) { const m = new T3.Mesh(new T3.CapsuleGeometry(.024, .15, 3, 6), new T3.MeshBasicMaterial({ color: '#0c0714' })); m.rotation.x = q * .8; x.add(m) } x.position.set(.352, .04, z * .15); x.rotation.y = z * -.42; x.visible = false; f.head.add(x); return x })
    const band = new T3.Mesh(new T3.TorusGeometry(.355, .05, 8, 24), f.white); band.rotation.x = Math.PI / 2; band.position.y = .15; f.head.add(band)
    f.hair = new T3.Group(); f.head.add(f.hair)
    // Fighter a has a wild mane, fighter b a tall flame. Both shoot up in the golden form.
    const spikes = s === 'a' ? [[0, .95, 0], [.5, .8, .2], [.4, .8, -.25], [-.5, .9, .3], [-.55, .9, -.3], [-1, .8, 0], [-1.35, .7, .25], [-1.35, .7, -.25], [-.1, .85, .5], [-.1, .85, -.5]] : [[.15, 1.25, 0], [-.2, 1.35, .12], [-.2, 1.35, -.12], [.35, 1, .2], [.35, 1, -.2], [-.55, 1.1, 0], [-.4, .9, .35], [-.4, .9, -.35]]
    f.spikes = spikes.map(([lean, len, side]) => { const geo = new T3.ConeGeometry(.17, len * .8, 7); geo.translate(0, len * .4 + .22, 0); const h = new T3.Mesh(geo, f.hairM), o = new T3.Mesh(geo, INK); o.scale.set(1.16, 1.04, 1.16); h.add(o); h.castShadow = true; h.rotation.set(side * 1.2, 0, -lean); h.userData = { lean, side }; f.hair.add(h); return h })
    f.tail = Array.from({ length: 2 }, () => { const geo = new T3.PlaneGeometry(1, .13, 8, 1); geo.translate(-.5, 0, 0); const m = new T3.Mesh(geo, toon('#fff', { side: T3.DoubleSide })); m.position.set(-.34, .13, 0); f.head.add(m); return m })
    { const c = f.hat = new T3.Group(), m = toon('#ffd23f', { emissive: '#7a4a00', emissiveIntensity: .5 }), add2 = (g, x, y, z, grow = 1.06) => { const q = new T3.Mesh(g, m), o = new T3.Mesh(g, INK); o.scale.setScalar(grow); q.add(o); q.position.set(x, y, z); c.add(q) } // a slice of cheese that melted over the hair
      add2(new T3.SphereGeometry(.44, 18, 8, 0, TAU, 0, 1.12), 0, .03, 0); for (const [a, l] of [[1.25, .07], [1.85, .2], [2.5, .1], [3.14, .24], [3.8, .1], [4.45, .22], [5.05, .06]]) add2(new T3.CapsuleGeometry(.062, l, 4, 8), Math.cos(a) * .405, .2 - l / 2, Math.sin(a) * .405, 1.12); c.visible = false; f.head.add(c); f.hatK = 0 }
    f.belt = new T3.Mesh(new T3.CylinderGeometry(.19, .19, .11, 14), f.white); rig.add(f.belt)
    f.auraU = { t: clockU, c: { value: new T3.Color() }, a: { value: 0 }, seed: { value: s === 'a' ? 0 : 9 } }
    f.aura = new T3.Mesh(new T3.PlaneGeometry(4.6, 6.6), new T3.ShaderMaterial({ uniforms: f.auraU, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, vertexShader: VUV, fragmentShader: `varying vec2 vUv;uniform float t,a,seed;uniform vec3 c;${NOISE}
      void main(){vec2 p=(vUv-vec2(.5,.36))*vec2(2.,2.3);float w=fbm(vec2(p.x*3.4+seed,p.y*2.2-t*4.2));p.x+=(w-.47)*(.35+max(0.,p.y)*.75);
      float r=length(vec2(p.x*(1.25+max(0.,p.y)*.9),p.y*(p.y<0.?1.6:.62)));float o=smoothstep(.98,.5,r),i=smoothstep(.12,.72,r);
      float streak=.55+.75*fbm(vec2(p.x*9.+seed,p.y*1.6-t*7.));float v=o*(.05+i*streak)*a;gl_FragColor=vec4(c*v*1.05,v);}` })); f.aura.renderOrder = -1; scene.add(f.aura)
    f.shield = new T3.Mesh(new T3.IcosahedronGeometry(1.75, 2), new T3.MeshBasicMaterial({ color: hot('#7fd4ff', 1.4), wireframe: true, transparent: true, opacity: 0, blending: T3.AdditiveBlending, depthWrite: false })); scene.add(f.shield)
    // The attack zone on the ground during a wind-up, and the spot below a flier.
    f.zoneU = { c: { value: new T3.Color() }, k: { value: 0 }, a: { value: 0 }, round: { value: 0 }, asp: { value: 1 } }
    f.zone = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.ShaderMaterial({ uniforms: f.zoneU, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, blending: T3.AdditiveBlending, vertexShader: VUV, fragmentShader: `varying vec2 vUv;uniform vec3 c;uniform float k,a,round,asp;
      void main(){vec2 q=vUv;float e,f;if(round>.5){float r=length(q-.5)*2.;e=smoothstep(.1,.0,abs(r-.92))+smoothstep(.1,0.,abs(r-(1.-k)*.9));f=step(r,.92)*.22;}
      else{vec2 d=min(q,1.-q)*vec2(asp,1.);e=smoothstep(.09,.03,min(d.x,d.y));float ch=step(.5,fract(q.x*asp*1.2-abs(q.y-.5)*1.2-k*2.));f=step(q.x,k)*(.2+.35*ch);}
      float v=clamp(e+f,0.,1.)*a;gl_FragColor=vec4(c*v*1.5,v);}` })); f.zone.rotation.order = 'YXZ'; f.zone.rotation.x = -Math.PI / 2; f.zone.visible = false; scene.add(f.zone)
    f.tether = new T3.Mesh(new T3.CylinderGeometry(.02, .02, 1, 5), add('#fff', { opacity: .35 })); f.spot = new T3.Mesh(new T3.RingGeometry(.5, .6, 28), add('#fff', { opacity: .6 })); f.spot.rotation.x = -Math.PI / 2; scene.add(f.tether, f.spot)
    Object.assign(f, { q: posed('idle'), key: null, P: V3(X(s === 'a' ? 4 : 8), 0, 0), yaw: s === 'a' ? 0 : Math.PI, spin: 0, flip: 0, shove: null, loose: 0, aim: null, floor: 'down', floorT: 1, feet: [1, 2].map(() => ({ p: V3(), from: V3(), to: V3(), k: 1, w: 0 })), reach: 0, lay: null, hp: 100, st: 4, power: 0, sup: 0, glow: 0, fly: false, limit: false, z: 0, x: s === 'a' ? 4 : 8, j: {} })
  }
  /** How deep parts sink into each other right now, in metres, measured on the drawn shapes. Used by the checks. */
  function sunk() {
    const body = f => { const j = f.j, W = (n, a, b, c, soft, w) => arc3(j[a], j[b], j[c], soft).map((p, i) => ({ n, u: i / SEG, p: f.rig.localToWorld(p.clone()), r: girth(w, i / SEG) })), ball = (n, k, r) => ({ n, u: 1, p: f.rig.localToWorld(j[k].clone()), r }); return { torso: W('torso', 'hip', 'mid', 'neck', 1, WIDE.torso), head: [ball('head', 'head', SKULL)], arm1: [...W('arm1', 'sh1', 'e1', 'h1', .62, WIDE.arm), ball('arm1', 'h1', FIST)], arm2: [...W('arm2', 'sh2', 'e2', 'h2', .62, WIDE.arm), ball('arm2', 'h2', FIST)], leg1: [...W('leg1', 'hp1', 'k1', 'f1', .55, WIDE.leg), ball('leg1', 'f1', FOOT)], leg2: [...W('leg2', 'hp2', 'k2', 'f2', .55, WIDE.leg), ball('leg2', 'f2', FOOT)] } }
    const deep = (A, B, ua = 0, ub = 0) => { let m = 0; for (const a of A) if (a.u >= ua) for (const b of B) if (b.u >= ub) m = Math.max(m, a.r + b.r - a.p.distanceTo(b.p)); return +m.toFixed(3) }, out = {}
    const both = SIDES.map(s => body(F[s])); both.forEach((b, i) => { const o = out[SIDES[i]] = {}; for (const n of ['arm1', 'arm2']) { o[n + ' torso'] = deep(b[n], b.torso, .3); o[n + ' head'] = deep(b[n], b.head, .3); o[n + ' legs'] = Math.max(deep(b[n], b.leg1, .3), deep(b[n], b.leg2, .3)) } o['arm1 arm2'] = deep(b.arm1, b.arm2, .3, .3); o['leg1 leg2'] = deep(b.leg1, b.leg2, .42, .42); o['legs torso'] = Math.max(deep(b.leg1, b.torso, .5), deep(b.leg2, b.torso, .5)); o['legs head'] = Math.max(deep(b.leg1, b.head, .4), deep(b.leg2, b.head, .4)) })
    out.pair = { cores: deep([...both[0].torso, ...both[0].head], [...both[1].torso, ...both[1].head]), limbs: Math.max(...[[0, 1], [1, 0]].flatMap(([x, y]) => ['arm1', 'arm2', 'leg1', 'leg2'].map(n => deep(both[x][n], [...both[y].torso, ...both[y].head], .3)))), legs: Math.max(...['leg1', 'leg2'].flatMap(n => ['leg1', 'leg2'].map(q => deep(both[0][n], both[1][q], .3, .3)))) }; return out
  }
  function paint(s, color) { const f = F[s]; if (f.color === color) return; f.color = color; f.skin.color.set(color).lerp(new T3.Color('#ffffff'), .25); f.skin.emissive.set(color).multiplyScalar(.22); f.gi.color.set(color).multiplyScalar(.62); f.gi.emissive.set(color).multiplyScalar(.1); f.skinE = f.skin.emissive.clone(); f.giE = f.gi.emissive.clone(); f.tail.forEach(t => t.material.color.set(color)); f.zoneU.c.value.set(color); f.spot.material.color.set(color); $('arena').style.setProperty('--' + s, color); for (const k of ['d', 'c']) $(k + s).style.setProperty('--c', color) }
  // Two fighters may pick nearly the same colour. Then b gets the opposite hue, in the arena only.
  function apart(a, b) { const x = {}, y = {}, c = new T3.Color(b); new T3.Color(a).getHSL(x); c.getHSL(y); const d = Math.abs(x.h - y.h); return Math.min(d, 1 - d) < .14 ? '#' + c.setHSL((x.h + .5) % 1, Math.max(.75, y.s), cl(y.l, .5, .65)).getHexString() : b }
  const DEG = Math.PI / 180
  /** Forward kinematics: a pose becomes joint positions. The fighter looks along +x. */
  function joints(p) {
    const v = (o, a, l) => [o[0] + Math.sin(a * DEG) * l, o[1] + Math.cos(a * DEG) * l], d = (o, a, l) => v(o, 180 - a, l)
    const solve = lift => { const c = (p[11] || 0) / 2, up = p[0] + c, hip = [0, 78 + lift], mid = v(hip, p[0] - c, 31), neck = v(mid, up, 31), sh = v(neck, 180 + up, 9), e1 = d(sh, p[2], 33), h1 = d(e1, p[2] + p[3], 31), e2 = d(sh, p[4], 33), h2 = d(e2, p[4] + p[5], 31), k1 = d(hip, p[6], 41), f1 = d(k1, p[6] + p[7], 40), k2 = d(hip, p[8], 41), f2 = d(k2, p[8] + p[9], 40); return { hip, mid, neck, head: v(neck, up * .75, 24), sh1: sh, sh2: sh, e1, h1, e2, h2, hp1: hip, hp2: hip, k1, f1, k2, f2 } }
    let j = solve(p[1]); const low = Math.min(...Object.values(j).map(q => q[1])) - 8, open = (p[12] || 0) * DEG; if (low < 0) j = solve(p[1] - low)
    const tw = (p[10] || 0) * DEG, ht = -tw * .4, off = { sh1: [tw, .28, 0], e1: [tw, .28, .07], h1: [tw, .28, .02], sh2: [tw, -.28, 0], e2: [tw, -.28, -.07], h2: [tw, -.28, -.02], hp1: [ht, .13, 0], k1: [ht, .13, .07], f1: [ht, .13, .08], hp2: [ht, -.13, 0], k2: [ht, -.13, -.07], f2: [ht, -.13, -.08] }, o = {}
    for (const k in j) { const [a, r, z] = off[k] || [0, 0, 0]; o[k] = V3(j[k][0] * U + Math.sin(a) * r, j[k][1] * U, Math.cos(a) * r + z) }
    if (open) { // swing every limb outward around the vertical, joint by joint, and rest the head on the floor instead of in it
      for (const [a, b, c, side] of [['sh1', 'e1', 'h1', 1], ['sh2', 'e2', 'h2', -1], ['hp1', 'k1', 'f1', .55], ['hp2', 'k2', 'f2', -.55]]) { const w = open * side, u = o[b].clone().sub(o[a]), v = o[c].clone().sub(o[b]), out = q => V3(q.x * Math.cos(w), q.y, Math.abs(q.x) * Math.sin(w)); o[b].copy(o[a]).add(out(u)); o[c].copy(o[b]).add(out(v)) }
      o.head.y = Math.max(o.head.y, .4)
    }
    return o
  }
  /** Two-bone IK: puts the end of a limb on a target and bends the middle joint toward the pole. */
  const ik1 = V3(), ik2 = V3(), ik3 = V3(), BASIS = new T3.Matrix4(), TURN = new T3.Quaternion(), WHITE = new T3.Color(.8, .76, .7)
  function limb(root, mid, end, target, l1, l2, pole, w) {
    if (w <= .001) return; ik1.copy(target).sub(root); const len = ik1.length(), d = cl(len, Math.abs(l1 - l2) + .03, l1 + l2 - .015); if (len < .001) return; ik1.divideScalar(len)
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); ik2.copy(pole).addScaledVector(ik1, -pole.dot(ik1)); if (ik2.lengthSq() < 1e-6) ik2.set(0, 0, 1); ik2.normalize()
    const m = root.clone().addScaledVector(ik1, a).addScaledVector(ik2, h), e = root.clone().addScaledVector(ik1, d); mid.lerp(m, w); end.lerp(e, w)
  }
  // Upper arms leave a little after the body and forearms a little after them, so every blow travels outward like a whip.
  const SWAY = [2.5, 1.5, 6, 7, 6, 7, 2.5, 3, 2.5, 3, 4, 5, 0], LAG = [0, 0, .12, .3, .12, .3, 0, .14, 0, .14, 0, .04, 0], CURVE = { snap: u => 1 - (1 - u) ** 4, calm: u => inout(u), fall: u => u * u, strike: u => 1 - (1 - u) ** 2.2 }
  /** Brings a fighter to a named pose in d seconds and holds it there. A hold keeps creeping a few degrees onward, which keeps it alive. */
  function pose(f, n, d, curve, tw, live, dt, mod, id = n) {
    let k = f.key; if (!k || k.id !== id) { // every change of pose is a little different: a few degrees, a little faster or slower
      const u = f.dice || Math.random, exact = curve === 'exact', loose = exact ? .25 : 1; k = { id, n, t: 0, d: Math.max(.001, d * (exact ? 1 : .84 + u() * .4)), curve: exact ? 'snap' : curve, lag: .7 + u() * .6, off: SWAY.map(a => (u() * 2 - 1) * a * loose) }
      const to = posed(n, tw), from = f.q.slice(); for (const i of [2, 4]) from[i] += 360 * Math.round((to[i] - from[i]) / 360); k.from = from; f.key = k }
    k.t += dt; const to = posed(n, tw), u = cl(k.t / k.d), late = 1 - Math.exp(-Math.max(0, k.t - k.d) * 2.2), fl = f.flinch, kick = fl ? Math.exp(-fl.t / .1) * (1 - Math.exp(-fl.t / .012)) : 0; if (fl && (fl.t += dt) > .7) f.flinch = null
    for (let i = 0; i < CH; i++) { const goal = to[i] + k.off[i] + (mod?.[i] || 0), go = goal - k.from[i], w = LAG[i] * .55 * k.lag, v = CURVE[k.curve](cl((u - w) / (1 - w))); f.q[i] = k.from[i] + go * v + cl(go * .06, -4, 4) * late + (live?.[i] || 0) * v + (fl ? fl.v[i] * kick : 0) }
  }
  /** Straight to the last frame of a pose: the contact of a blow is never in between. */
  const strikeNow = (f, n, tw = 0, mod, id = n) => { f.key = { id, n, from: f.q.slice(), t: 1, d: .001, curve: 'snap', lag: 1, off: SWAY.map(() => 0) }; f.q = posed(n, tw).map((v, i) => v + (mod?.[i] || 0)) }
  const world = (f, j) => f.rig.localToWorld(f.j[j].clone()), chest = f => world(f, 'neck').lerp(world(f, 'hip'), .35)
  /* ---------- solid bodies ---------- */
  // Nothing may sink into anything: after every pose, each limb is checked along its whole length against its own body and the rival's,
  // and swung out of whatever it is in. Bones keep their length, a limb leaves on its own side of the body, and a fist on its target stays there.
  const LIMBS = [['leg1', 'hp1', 'k1', 'f1', .55, 1], ['leg2', 'hp2', 'k2', 'f2', .55, -1], ['arm1', 'sh1', 'e1', 'h1', .62, 1], ['arm2', 'sh2', 'e2', 'h2', .62, -1]], TOUCHING = .012
  const LONG = { arm: [33 * U, 31 * U], leg: [41 * U, 40 * U] }, TIP = { arm: FIST, leg: FOOT }, dL = V3(), nL = V3(), outL = V3(), biasL = V3()
  const chain = (j, [n, a, b, c, soft]) => { const k = n.slice(0, 3), L = arc3(j[a], j[b], j[c], soft).map((p, i) => ({ x: p.x, y: p.y, z: p.z, u: i / SEG, r: girth(WIDE[k], i / SEG) })); L.push({ x: j[c].x, y: j[c].y, z: j[c].z, u: 1, r: TIP[k] }); return L }
  const core = j => [...arc3(j.hip, j.mid, j.neck, 1).map((p, i) => ({ x: p.x, y: p.y, z: p.z, u: i / SEG, r: girth(WIDE.torso, i / SEG) })), { x: j.head.x, y: j.head.y, z: j.head.z, u: 1, r: SKULL }]
  const toRig = (list, from, to) => list.map(q => { to.rig.worldToLocal(from.rig.localToWorld(ik3.set(q.x, q.y, q.z))); return { x: ik3.x, y: ik3.y, z: ik3.z, u: q.u, r: q.r } })
  /** Two torsos and heads never share a place: both fighters give way, half each. */
  function makeRoom(a, b) {
    const A = core(a.j).map(q => ({ ...q, p: a.rig.localToWorld(V3(q.x, q.y, q.z)) })), B = core(b.j).map(q => ({ ...q, p: b.rig.localToWorld(V3(q.x, q.y, q.z)) })), d = b.g.position.clone().sub(a.g.position).setY(0); if (d.lengthSq() < .01) d.set(a.face, 0, 0); d.normalize(); let push = 0
    for (let i = 0; i < 6; i++) { let more = 0; for (const p of A) for (const q of B) { const R = p.r + q.r + .03; dL.copy(q.p).sub(p.p).addScaledVector(d, push); const l2 = dL.lengthSq(); if (l2 >= R * R - 1e-6) continue; const k = dL.dot(d); more = Math.max(more, -k + Math.sqrt(Math.max(0, k * k - l2 + R * R))) } if (!more) break; push += more } // passing one part may meet the next
    if (push > 0) { a.g.position.addScaledVector(d, -push / 2); b.g.position.addScaledVector(d, push / 2); a.g.updateMatrixWorld(true); b.g.updateMatrixWorld(true) }
  }
  function solid(f, o, dt) {
    f.dodge ||= {}; const j = f.j, raw = {}, ease = Math.exp(-dt * 13), own = core(j), foe = o ? toRig(core(o.j), o, f) : [], foeLegs = o ? [LIMBS[0], LIMBS[1]].flatMap(l => toRig(chain(o.j, l), o, f)) : [], away = o ? f.rig.worldToLocal(ik3.copy(o.g.position).setY(o.g.position.y + 1.4)).clone().sub(j.mid).setY(0).normalize().negate() : V3(-1, 0, 0)
    const grounded = f.P.y < .05 && !f.flip, done = {}
    // Each limb starts from the way out it took a moment ago and eases back from there: no flicker between two ways out.
    for (const [n, a, b, c] of LIMBS) { raw[b] = j[b].clone(); raw[c] = j[c].clone(); const m = f.dodge[n]; if (!m || m.b.lengthSq() + m.c.lengthSq() < 1e-5) continue; const held = f.reach > .5 && f.now && (f.now.limb === c || f.now.move === 'grab' && n[0] === 'a'), [l1, l2] = LONG[n.slice(0, 3)], end = j[c].clone(); if (!held) end.addScaledVector(m.c, ease); limb(j[a], j[b], j[c], end, l1, l2, biasL.copy(j[b]).addScaledVector(m.b, ease).sub(j[a]), 1) }
    for (let pass = 0; pass < 2; pass++) for (const l of LIMBS) {
      const [n, a, b, c, , side] = l, kind = n.slice(0, 3), twin = kind + (side > 0 ? 2 : 1), [l1, l2] = LONG[kind]; let held = f.reach > .5 && f.now && (f.now.limb === c || f.now.move === 'grab' && kind === 'arm')
      outL.copy(j['sh1']).sub(j['sh2']); if (kind === 'leg') outL.copy(j.hp1).sub(j.hp2); outL.normalize().multiplyScalar(side)
      // What this limb has to stay out of, and from which point on: roots belong inside the body.
      const own1 = kind === 'arm' ? .28 : .5, walls = [[own, own1, 0, outL], [foe, .3, 0, away]]
      if (kind === 'arm') walls.push([done.leg1 || chain(j, LIMBS[0]), .28, 0, outL], [done.leg2 || chain(j, LIMBS[1]), .28, 0, outL]); else walls.push([foeLegs, .34, .34, away])
      const other = done[twin] || (pass ? chain(j, LIMBS.find(q => q[0] === twin)) : null); if (other) walls.push([other, kind === 'arm' ? .28 : .4, kind === 'arm' ? .28 : .4, outL])
      for (let i = 0; i < 40; i++) {
        if (i === 12) held = false // rather miss by a hand than sink in
        const L = chain(j, l); let worst = TOUCHING / 2, S = null, Q = null, bias = null
        for (const [list, from, qf, way] of walls) for (const q of list) { if (q.u < qf) continue; for (const p of L) { if (p.u < from ) continue; const x = p.x - q.x, y = p.y - q.y, z = p.z - q.z, R = p.r + q.r, d2 = x * x + y * y + z * z; if (d2 >= R * R) continue; const deep = R - Math.sqrt(d2); if (held && way === away && p.u > .8 && deep < .025) continue; if (deep > worst) { worst = deep; S = p; Q = q; bias = way } } }
        if (!S) break; const R = S.r + Q.r + TOUCHING; dL.set(S.x - Q.x, S.y - Q.y, S.z - Q.z); nL.copy(dL).addScaledVector(bias, Math.max(0, .4 * R - dL.dot(bias))); if (nL.lengthSq() < 1e-6) nL.copy(bias); nL.normalize(); const k = dL.dot(nL), go = -k + Math.sqrt(Math.max(0, k * k - dL.lengthSq() + R * R))
        const near = S.u < .5, lift = go * 1.1, m1 = near ? lift / (2 * S.u) : lift * (held ? 1 / Math.max(.3, 2 - 2 * S.u) : 1), m2 = held ? 0 : near ? m1 * 1.3 : lift, mid = j[b].clone().addScaledVector(nL, m1), end = j[c].clone().addScaledVector(nL, m2); // close to the root the whole limb swings, further out it bends
         if (grounded && end.y < .15) end.y = .15
        limb(j[a], j[b], j[c], end, l1, l2, biasL.copy(mid).sub(j[a]), 1)
      }
      done[n] = chain(j, l)
    }
    for (const [n, , b, c] of LIMBS) f.dodge[n] = { b: j[b].clone().sub(raw[b]), c: j[c].clone().sub(raw[c]) }
  }
  /** Both bodies, step by step: place them, make room, bend the limbs, keep everything solid, then draw. */
  function buildBoth(dt) { const [a, b] = SIDES.map(s => F[s]); setBody(a, dt); setBody(b, dt); if (a.g.visible && b.g.visible) makeRoom(a, b); reachOut(a, dt); reachOut(b, dt); solid(a, b, dt); solid(b, a, dt); flesh(a, dt, b); flesh(b, dt, a) }
  function setBody(f, dt) {
    if (f.struck > 0) f.struck -= stop > 0 ? 1 / 60 * PACE * speed : dt; { const w = calm ? 0 : cl((f.struck || 0) * 22); f.skin.emissive.copy(f.skinE).lerp(WHITE, w); f.gi.emissive.copy(f.giE).lerp(WHITE, w); f.white.emissive.copy(WHITE).multiplyScalar(w) }
    // A shove moves the whole body once: out fast, back slowly.
    f.g.position.copy(f.P); if (f.shove) { const k = f.shove; k.t += dt; f.g.position.addScaledVector(k.d, k.a * CURVE.snap(cl(k.t / .1)) * (1 - inout((k.t - .16) / .3))); if (k.t > .46) f.shove = null }
    f.back = lerp(f.back || 0, f.floor === 'plant' && f.lay != null && f.lay < .5 ? .95 : 0, cl(dt * 9)); f.g.position.x -= Math.cos(f.yaw) * f.back; f.g.position.z += Math.sin(f.yaw) * f.back // a face plant folds forward, so the feet give way
    f.g.rotation.y = f.yaw; f.body.rotation.set(0, f.spin, f.flip); f.g.updateMatrixWorld(true)
    f.j = joints(f.q)
  }
  function reachOut(f, dt) {
    const j = f.j, [thigh, shin] = LONG.leg, [arm, fore] = LONG.arm
    f.feet.forEach((q, i) => {
      const n = i + 1, home = f.rig.localToWorld(j['f' + n].clone()); home.y = .15
      const want = f.planted && f.P.y < .08 && !f.spin && !f.flip ? 1 : 0; if (!want || q.w < .02) { q.p.copy(home); q.k = 1 } q.w = lerp(q.w, want, cl(dt * 24))
      if (q.k < 1) { q.k = Math.min(1, q.k + dt / .1); q.to.lerp(home, cl(dt * 20)); q.p.lerpVectors(q.from, q.to, inout(q.k)); q.p.y = .15 + Math.sin(q.k * Math.PI) * .2 }
      else if (q.p.distanceTo(home) > .46 && f.feet[1 - i].k >= .6) { q.k = 0; q.from.copy(q.p); q.to.copy(home) }
      limb(j['hp' + n], j['k' + n], j['f' + n], f.rig.worldToLocal(q.p.clone()), thigh, shin, FWD, q.w)
    })
    if (f.reach > .01 && f.aim && f.now) { const c = f.now, aim = f.rig.worldToLocal(f.aim.clone()), back = V3(-.4, -1, 0)
      if (c.limb[0] === 'f') limb(j.hp1, j.k1, j.f1, aim, thigh, shin, UP, f.reach); else { const n = c.limb[1]; limb(j['sh' + n], j['e' + n], j['h' + n], aim, arm, fore, back, f.reach); if (c.move === 'grab') limb(j.sh2, j.e2, j.h2, aim.add(ik3.set(0, 0, -.3)), arm, fore, back, f.reach) } }
  }
  function flesh(f, dt, o) {
    const j = f.j, I = f.ink; I.torso.set(arc3(j.hip, j.mid, j.neck, 1)); I.yoke.set(arc3(j.sh1, ik3.copy(j.neck).lerp(j.mid, .16), j.sh2, .8)); I.arm1.set(arc3(j.sh1, j.e1, j.h1, .62)); I.arm2.set(arc3(j.sh2, j.e2, j.h2, .62)); I.leg1.set(arc3(j.hp1, j.k1, j.f1, .55)); I.leg2.set(arc3(j.hp2, j.k2, j.f2, .55))
    f.balls.forEach(b => { b.m.position.copy(j[b.j]); if (b.j[0] !== 'f') return; const n = b.j[1], flat = f.feet[n - 1].w; ik1.copy(j['k' + n]).sub(j[b.j]).normalize().lerp(UP, flat).normalize(); ik2.copy(FWD).addScaledVector(ik1, -ik1.x); if (ik2.lengthSq() < .02) ik2.set(0, 1, 0).addScaledVector(ik1, -ik1.y); ik2.normalize(); b.m.quaternion.setFromRotationMatrix(BASIS.makeBasis(ik2, ik1, ik3.crossVectors(ik2, ik1))); b.m.position.addScaledVector(ik2, .1) })
    // The head keeps its eyes on the rival while the fighter is in control, and goes with the neck when not.
    f.head.position.copy(j.head); f.loose = lerp(f.loose, phase === 'beat' && f.hit && t - f.hit.t < sec(.2) ? .75 : f.lay != null || f.hp <= 0 ? 1 : 0, cl(dt * 20)); { const look = o ? Math.atan2(o.P.y - f.P.y, Math.max(1.5, Math.hypot(o.P.x - f.P.x, o.P.z - f.P.z))) * .55 : 0; ik1.copy(j.head).sub(j.neck); const roll = Math.atan2(-ik1.x, ik1.y); f.head.rotation.set(0, (f.q[10] || 0) * DEG * -.2 * (1 - f.loose), lerp(roll * .3 + look, roll, f.loose))
      const lies = f.lay != null && f.lay < .5; f.loll = lerp(f.loll || 0, lies ? 1 : 0, cl(dt * 9)); if (f.loll > .01 && f.floor !== 'plant') f.head.quaternion.premultiply(TURN.setFromAxisAngle(ik1.normalize(), f.loll * .85 * (Math.cos(f.yaw) >= 0 ? -1 : 1))) // the face rolls toward the camera
      f.tail.forEach(t => t.rotation.z = f.loll * (f.floor === 'plant' ? 1.45 : -1.3)) }
    f.hatK = lerp(f.hatK, f.cheesed ? 1 : 0, cl(dt * 16)); f.hat.visible = f.hatK > .05; f.hat.scale.set(f.hatK, f.hatK * (1 + Math.sin(clock * 3) * .015), f.hatK)
    f.belt.position.copy(j.hip).lerp(j.mid, .44); f.belt.quaternion.setFromUnitVectors(UP, ik1.copy(j.mid).sub(j.hip).normalize())
    // Hair and headband drag behind the movement of the head.
    const h = f.rig.localToWorld(ik3.copy(j.head)); f.headAt = f.headAt || h.clone(); const drag = dt > 1e-5 && stop <= 0 ? cl(((h.x - f.headAt.x) * (Math.cos(f.yaw) >= 0 ? 1 : -1)) / dt * .06, -.7, .7) : f.drag || 0; f.drag = lerp(f.drag || 0, drag, cl(dt * 12)); f.headAt.copy(h)
    const up = f.sup; f.spikes.forEach((h, i) => { h.rotation.z = -h.userData.lean * (1 - up * .55) + f.drag * .7 + Math.sin(clock * (3 + up * 14) + i) * (.02 + up * .05); h.scale.set(1 + up * .15, 1 + up * .45, 1 + up * .15) })
    f.tail.forEach((t, i) => { const a = t.geometry.attributes.position; for (let k = 0; k < a.count; k++) { const q = -a.getX(k); a.setZ(k, Math.sin(clock * 7 - q * 5 + i) * .11 * q); a.setY(k, (k < 9 ? .065 : -.065) - q * (.3 + i * .3) * (1 - Math.min(.9, Math.abs(f.drag) * 1.4)) + Math.sin(clock * 5 - q * 4 + i * 2) * .08 * q) } a.needsUpdate = true })
    f.hairM.color.set('#1b1426').lerp(tmpC.set('#ffd21a'), up); f.hairM.emissive.set('#ffb000').multiplyScalar(up * .9); { const out = f.hp <= 0 && f.lay != null; f.cross.forEach(e => e.visible = out); f.eyes.forEach(e => e.visible = !out) } f.eyes.forEach(e => e.material.color.set('#0c0714').lerp(hot('#3affd0', 1.6), up)); f.g.updateMatrixWorld(true); smear(f, dt)
  }
  /** The stroke a fast fist or foot leaves behind: it grows during the strike, stands through the freeze and is gone right after. */
  function smear(f, dt) {
    const e = phase === 'beat' && f.ev, run = e && (e.move === 'dash' || e.move === 'dodge'), c = e && !run && f.out?.find(q => q.limb && t > q.t - sec(q.of > 1 ? .06 : .11) && t < q.t + .012), k = run ? 'mid' : c?.limb, T = f.trail; if (!e || calm || !melee(e) && !run) { T.length = 0; return f.smear.show(false) } const now = run ? t > .06 && t < .26 : !!c; if (c && f.smearOf !== c.i) { f.smearOf = c.i; T.length = 0 }
    if (now) { const p = world(f, k); if (!T.length || T.at(-1).p.distanceTo(p) > .05) T.push({ p, l: .11 }) } if (stop <= 0) T.forEach(q => q.l -= dt * (now ? .3 : 1.6)); while (T.length && T[0].l <= 0) T.shift()
    const long = T.length > 2 && T[0].p.distanceTo(T.at(-1).p) > .3; f.smear.show(long && f.g.visible); if (long) { f.smearM.color.copy(hot(f.color || '#fff', 1.15)).lerp(tmpC.set('#fff'), .25); f.smearM.opacity = .8 * cl(T.at(-1).l / .06); f.smear.set(along(T.map(q => q.p)), (run ? 1.7 : .6) + .4 * cl(T.length / 6)) }
  }
  const THICK = { head: .43, chest: .27, f1: .2 }
  /** Where a blow lands: on the part it is meant for, or on the nearest part of the rival if that is out of reach. */
  function contact(f, o, c, need = false) { // need: how far the limb is from reaching its true target
    const leg = c.limb[0] === 'f', root = world(f, leg ? 'hp1' : c.limb === 'h2' ? 'sh2' : 'sh1'), far = (leg ? 81 : 64) * U, side = V3().copy(f.P).sub(o.P).setY(0).normalize(), at = ([part, z]) => (part === 'chest' ? chest(o) : world(o, part)).addScaledVector(side, z + .12)
    const want = c.move === 'uppercut' ? world(o, 'head').addScaledVector(side, .3).add(ik3.set(0, -.34, 0)) : at([c.part, THICK[c.part]]); // an uppercut meets the chin from below
    if (need) return want.distanceTo(root) - far; if (c.move === 'uppercut') return want; if (want.distanceTo(root) <= far + .24) return want; return [['head', .43], ['chest', .27], ['hip', .24], ['k1', .18], ['k2', .18], ['f1', .2]].map(at).concat(want).sort((a, b) => a.distanceTo(root) - b.distanceTo(root))[0]
  }
  /** Looks after hair, aura, shield and the marker under a flier. */
  function dress(s, dt, want, charging) {
    const f = F[s]; f.glow = lerp(f.glow, want, cl(dt * 6)); const size = .85 + f.power * .055 + charging * .3; f.auraU.a.value = f.glow; f.auraU.c.value.copy(tmpC.set(f.color || '#fff')).lerp(hot('#ffc21a', 1.5), f.sup * .85)
    ik1.copy(camera.position).sub(f.P).setY(0).normalize().multiplyScalar(-1.1); f.aura.position.set(f.P.x + ik1.x, 2.45 * size + f.P.y, f.P.z + ik1.z); f.aura.scale.setScalar(size); f.aura.rotation.y = Math.atan2(camera.position.x - f.P.x, camera.position.z - f.P.z); f.aura.visible = f.g.visible
    if (!calm && !paused && Math.random() < dt * (6 + f.glow * 60)) spark(V3(f.P.x + rnd(.9, -.9), f.P.y + rnd(.5), f.P.z + rnd(.6, -.6)), V3(0, rnd(5, 2), 0), f.sup > .5 ? GOLD : f.color || '#fff', .2, .7, 0, .5)
    if (f.sup > .5 && !paused && Math.random() < dt * 5) { f.zap = .1; } f.zap = (f.zap || 0) - dt; if (f.zap > 0) for (let i = 0; i < 2; i++) bolt(V3(f.P.x, f.P.y + 1.8, f.P.z), 1.1)
    const high = f.P.y > .7; f.tether.visible = f.spot.visible = high; if (high) { f.spot.position.set(f.P.x, .05, f.P.z); f.tether.position.set(f.P.x, f.P.y / 2, f.P.z); f.tether.scale.y = f.P.y }
  }

  /* ---------- finale ---------- */
  const big = wheel(2.1, .9); big.visible = false; scene.add(big)
  const dragon = new T3.Group(), DN = 64, scales = toon('#ffcf33', { emissive: '#c26a00', emissiveIntensity: .8 }), segs = Array.from({ length: DN }, (_, i) => { const r = 1.15 * Math.sin(Math.min(1, (DN - i) / DN * 1.5 + .06) * 1.57), m = new T3.Mesh(new T3.SphereGeometry(r, 12, 9), scales); if (i % 2 === 0) { const c = new T3.Mesh(new T3.ConeGeometry(r * .4, r * 1.4, 5), toon('#ff7a1a')); c.position.y = r * 1.2; m.add(c) } dragon.add(m); return m })
  { const h = segs[0], jaw = new T3.Mesh(new T3.ConeGeometry(.95, 2.7, 8), scales); jaw.rotation.x = Math.PI / 2; jaw.position.z = 1.5; h.add(jaw); for (const q of [-1, 1]) { const horn = new T3.Mesh(new T3.ConeGeometry(.22, 2.4, 6), toon('#fff2d0')); horn.position.set(q * .6, 1.2, -.7); horn.rotation.x = -.8; const eye = new T3.Mesh(new T3.SphereGeometry(.22, 10, 8), glow('#ff2a1a', 5)); eye.position.set(q * .62, .5, 1); const wh = new T3.Mesh(new T3.ConeGeometry(.06, 3.4, 5), toon('#fff2d0')); wh.position.set(q * 1.3, -.1, 1.6); wh.rotation.z = -q * 1.2; h.add(horn, eye, wh) } }
  dragon.visible = false; scene.add(dragon)
  const rays = new T3.Mesh(new T3.PlaneGeometry(44, 44), new T3.ShaderMaterial({ uniforms: { t: clockU, a: { value: 0 } }, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, vertexShader: VUV, fragmentShader: 'varying vec2 vUv;uniform float t,a;void main(){vec2 p=vUv-.5;float r=length(p)*2.,k=pow(.5+.5*sin(atan(p.y,p.x)*14.+t*.6),3.);gl_FragColor=vec4(vec3(1.,.66,.14)*k*smoothstep(1.,.05,r)*a,1.);}' })); rays.position.set(0, 6, -7); rays.visible = false; scene.add(rays)

  /* ---------- picture ---------- */
  const FX = { tDiffuse: { value: null }, c: { value: new T3.Vector2(.5, .5) }, blur: { value: 0 }, ca: { value: 0 }, inv: { value: 0 }, flash: { value: 0 }, lines: { value: 0 }, t: clockU, asp: { value: 2 } }
  let composer, bloom, fxPass
  if (renderer) {
    renderer.shadowMap.enabled = true; renderer.toneMapping = T3.NeutralToneMapping; composer = new T3.EffectComposer(renderer, new T3.WebGLRenderTarget(4, 4, { type: T3.HalfFloatType, samples: 4 }))
    bloom = new T3.UnrealBloomPass(new T3.Vector2(256, 256), .26, .5, 1.1); fxPass = new T3.ShaderPass(new T3.ShaderMaterial({ uniforms: FX, vertexShader: VUV, fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec2 c;uniform float blur,ca,inv,flash,lines,t,asp;${NOISE}
      void main(){vec2 d=vUv-c;vec3 s=vec3(0.);if(blur>.002){for(int i=0;i<9;i++)s+=texture2D(tDiffuse,c+d*(1.-blur*float(i)/9.)).rgb;s/=9.;}else s=texture2D(tDiffuse,vUv).rgb;
      if(ca>.0005){s.r=mix(s.r,texture2D(tDiffuse,c+d*(1.+ca)).r,.8);s.b=mix(s.b,texture2D(tDiffuse,c+d*(1.-ca)).b,.8);}
      vec2 q=d*vec2(asp,1.);float r=length(q),a=atan(q.y,q.x);float l=step(.66,n(vec2(a*34.,floor(t*22.)*3.1)))*smoothstep(.34,.85,r);s=mix(s,vec3(1.),l*lines*.75);
      float lum=dot(s,vec3(.3,.59,.11));vec3 ink=vec3(step(lum,.5))*vec3(1.,.93,.7);s*=1.-smoothstep(.55,1.25,length(vUv-.5)*1.5)*.45;s+=flash;s=mix(s,ink,inv);gl_FragColor=vec4(s,1.);}` }), 'tDiffuse')
    composer.addPass(new T3.RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(fxPass); composer.addPass(new T3.OutputPass())
  }
  let quality = Math.min(devicePixelRatio || 1, 1.6), slowFrames = 0, fastSince = 0
  function resize() { if (!renderer) return; const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setPixelRatio(quality); renderer.setSize(w, h, false); composer.setPixelRatio(quality); composer.setSize(w, h); camera.aspect = FX.asp.value = w / h; camera.updateProjectionMatrix(); scaleU.value = h * quality * 1.45 }
  new ResizeObserver(resize).observe(stage)

  /* ---------- cards ---------- */
  const arts = {}
  /** The art on a card is the fighter's own strike pose, drawn by the same skeleton. */
  function art(m) {
    if (arts[m]) return arts[m]; const n = { fly: 'rise' }[m] || m, j = joints(posed(S[n] ? n : 'idle')), P = k => `${(j[k].x * 24).toFixed(1)},${(-j[k].y * 24).toFixed(1)}`, L = (...k) => `<polyline points="${k.map(P).join(' ')}"/>`, [hx, hy] = P('head').split(',').map(Number)
    const mark = { cheese_throw: '<path d="M44-52l16-7v12zM58-36l12-5v9z"/>', fondue: '<path d="M38-58L90-72v36L38-46z"/>', block: '<path d="M34-88q22 40 0 80" class="o"/>', parry: '<path d="M36-84q20 36 0 70M46-78q16 30 0 58" class="o"/>', fly: '<path d="M-26 4v-26M0 10v-20M26 4v-26" class="o"/>', dash: '<path d="M-80-50h40M-86-34h40M-78-18h34" class="o"/>', sidestep: '<path d="M-38 4q38 18 76 0m-10-8l10 8-12 7" class="o"/>', charge: '<path d="M-44 0q-16-50 10-98 0 30 34 -8 34 38 34 8 26 48 10 98" class="o"/>', dodge: '<path d="M-58-70l12 12M-64-40h16M-58-10l12-12" class="o"/>', nibble: '<path d="M22-68l20-9v15z"/>', uppercut: '<path d="M34-20q14-50 0-88" class="o"/>', kick: '<path d="M10-24q50 0 58-46" class="o"/>', sweep: '<path d="M-20 6q50 10 80-6" class="o"/>' }[m] || ''
    const spikes = `<path class="h" d="M${hx - 9} ${hy - 2}l-7-13 8 5 0-14 7 11 7-13 1 15 9-6-6 15z"/>`
    return arts[m] = `<svg viewBox="-62 -112 124 122" aria-hidden="true"><g class="m">${mark}</g><g class="s">${L('hip', 'mid', 'neck')}${L('sh2', 'e2', 'h2')}${L('hp2', 'k2', 'f2')}${L('sh1', 'e1', 'h1')}${L('hp1', 'k1', 'f1')}</g>${spikes}<circle cx="${hx}" cy="${hy}" r="9"/></svg>`
  }
  const rule = makeRules({ rules: get('/api/rules'), art, names: s => [F[s].name, F[other(s)].name] }), when = (w, saw) => /^after /.test(w) ? `<span>${esc(w)}</span>` : rule.cond(w, saw)
  const head = c => `<header><b>${c.name && c.at ? esc(c.name) : title(c.move)}</b><i>${icon('stamina')}${rule.data?.moves[c.move]?.cost ?? ''}</i></header>`
  const oldCard = (c, i, cls = '') => `<div class="cd k-${KIND[c.move] || 'move'} ${cls}" data-i="${i}" data-t="card">${head(c)}${art(c.move)}<div class="if">${c.when?.length ? c.when.map(w => when(w)).join('') : '<span class="any">always</span>'}</div>${c.then ? `<div class="ch y">✓ ${title(c.then)}</div>` : ''}${c.else ? `<div class="ch n">✗ ${title(c.else)}</div>` : ''}<footer>${c.name ? esc(c.name) : ''}<u>R${c.round}</u></footer></div>`
  // A gate shows its conditions in order; a move shows where the spark leaves. Matches from before the boards keep their old cards.
  // take: the way the spark went. Conditions above it were false, the ones below were never looked at.
  const branch = (c, take, saw) => exits(c).map(([w, go]) => `<div class="br w${w} ${String(take) === String(w) ? 'take' : ''}" data-b="${w}"><u>${w === 'else' ? 'E' : w + 1}</u>${w === 'else' ? '<span class="cond">else</span>' : rule.cond(c.if[w].test, take === 'else' || w <= take ? saw : null)}<s>${ARROW[go]}</s></div>`).join('')
  const card = (c, i, cls = '', take, saw) => c.if ? `<div class="cd gate ${cls}" data-i="${i}" data-t="card" ${/show|dealt/.test(cls) ? '' : 'tabindex="0"'}><header><b>${icon('gate')}${c.name ? esc(c.name) : '<span class="gn">Gate</span>'}</b><i>${c.at}</i></header><div class="brs">${branch(c, take, saw)}</div></div>`
    : !c.at ? oldCard(c, i, cls) : `<div class="cd k-${KIND[c.move] || 'move'} ${cls}" data-i="${i}" data-t="card" ${/show|dealt/.test(cls) ? '' : 'tabindex="0"'}>${head(c)}${art(c.move)}${rule.stats(c.move)}<footer>${c.miss ? `<span class="ok">✓${ARROW[c.out]}</span><span class="ko">✗${ARROW[c.miss]}</span>` : `<span>then ${ARROW[c.out]}</span>`}<u>R${c.round}</u></footer></div>`

  /* ---------- what the rule cards say about this match ---------- */
  function aboutCard(s, i) {
    const deck = M?.rounds[ri]?.decks[s], c = deck?.[i]; if (!c) return null; const at = nets?.[s]?.[0], done = watched[ri] ?? -1, B = M.rounds[ri].beats.slice(0, done + 1).map(b => b[s])
    const link = rule.link, to = way => { const j = at?.next(i, way); return j == null ? 'to <button class="tl" data-t="start">START</button>' : `<b>${deck[j].at}</b> ${deck[j].if ? '<button class="tl" data-t="gate">Gate</button>' : `<button class="tl" data-t="move:${deck[j].move}">${title(deck[j].move)}</button>`}` }, dir = go => `<s>${ARROW[go]}</s>`
    const foot = `<p class="why">${c.at ? `Cell ${c.at} · ` : ''}added in round ${c.round}${at && c.at && at.topOf(c.at) !== i ? ' · covered by a newer card' : ''}</p>`
    if (c.if) { const by = {}; B.forEach(e => e.path?.forEach(q => q.card === i && (by[q.exit] = (by[q.exit] || 0) + 1))); return { icon: 'gate', title: c.name || 'Gate', html: `<p>${link('The first condition that is true decides where the spark goes. A gate costs no beat.', 'gate')}</p><ol class="ways">${exits(c).map(([w, go]) => `<li class="w${w}"><u>${w === 'else' ? 'E' : w + 1}</u><div>${w === 'else' ? 'Otherwise' : rule.cond(c.if[w].test) + `<span class="say2">If ${esc(rule.sentence(c.if[w].test, [F[s].name, F[other(s)].name]))}</span>`}<span class="to">${dir(go)} ${to(w)}${by[w] ? ` <em>taken ${by[w]}×</em>` : ''}</span></div></li>`).join('')}</ol>${foot}` } }
    const m = rule.moveCard(c.move), on = B.filter(e => e.card === i), dmg = on.reduce((a, e) => a + (e.dmg || 0), 0); if (!c.at) return { ...m, html: m.html + (c.when?.length ? `<div class="big">${c.when.map(w => when(w)).join('')}</div>` : '') + foot }
    return { ...m, title: c.name ? `${c.name} (${m.title})` : m.title, html: `${m.html}<ol class="ways">${c.miss ? `<li class="w0"><u>✓</u><div>It worked<span class="to">${dir(c.out)} ${to('out')}</span></div></li><li class="welse"><u>✗</u><div>It did not<span class="to">${dir(c.miss)} ${to('miss')}</span></div></li>` : `<li class="wout"><u>→</u><div>Then<span class="to">${dir(c.out)} ${to('out')}</span></div></li>`}</ol>${on.length ? `<p><b>This round so far:</b> played ${on.length}×, worked ${on.filter(e => e.worked).length}×${dmg ? `, ${dmg} damage` : ''}.</p>` : ''}${foot}` }
  }
  const KEYS = { prev: ['prev', 'Previous beat', 'Left arrow'], play: ['play', 'Play or pause', 'Space, or click the fight'], next: ['next', 'Next beat', 'Right arrow'], turns: ['turns', 'Turn by turn', 'Stops after every beat until you ask for the next one. T'], speed: ['speed', 'Speed', 'Up and down arrows'], sound: ['sound', 'Sound on or off', 'M'], volume: ['sound', 'Volume', ''], music: ['music', 'Music on or off', 'Effects stay on'], full: ['full', 'Full screen', 'F'] }
  function explain(key, d, s) {
    if (key.startsWith('key:')) { const [ic, a, b] = KEYS[key.slice(4)]; return { icon: ic, title: a, html: b ? `<p>${b}</p>` : '' } }
    if (key === 'card') return aboutCard(s, +d.i)
    if (key === 'crowd' && d.x && F[d.x]?.mood?.level) { const f = F[d.x], m = f.mood, base = rule.explain('crowd', {}, s), n = esc(f.name); return { ...base, icon: ['', 'bored', 'cross', 'mad'][m.level], title: ['', 'The crowd grumbles', 'The crowd is annoyed', 'Cheese at the ready'][m.level], html: `<p><b>${n}</b> has let ${m.n} beat${m.n > 1 ? 's' : ''} pass without a real attack. ${m.level === 3 ? 'The next one gets cheese.' : `It forgives ${m.limit}.`}</p>${base.html}` } }
    if (key === 'dmg') return sum(d)
    if (key === 'beat' && d.b != null) { const i = +d.b, b = i <= (watched[ri] ?? -1) && M.rounds[ri].beats[i], hot = i > 15 ? 'overtime' : i > 11 ? 'meltdown' : ''; return { icon: 'beat', title: `Beat ${i + 1}`, html: (b ? `<ol class="ways">${SIDES.map(q => `<li><i class="dot2 ${q}"></i><div><b>${esc(F[q].name)}</b> <button class="tl" data-t="move:${b[q].move}">${title(b[q].move)}</button>${b[q].result ? ` · ${b[q].result}` : ''}${b[q].dmg ? `<span class="to">${icon('damage')}${hurt(i, q, b[q].dmg)} damage</span>` : ''}${b[q].boo ? `<span class="to">${icon('crowd')} ${rule.link(`${b[q].boo} from the crowd`, '')}</span>` : ''}</div></li>`).join('')}</ol>` : '<p>Not watched yet. Click to jump here.</p>') + (hot ? `<p>${rule.link(hot === 'overtime' ? 'Part of overtime.' : 'Part of the meltdown.', '')}</p>` : '') } }
    if (key === 'pile') { const deck = M.rounds[ri].decks[s], under = deck.map((c, i) => [c, i]).filter(([c]) => c.at === d.x).slice(0, -1), g = rule.explain('pile', d, s); return { ...g, html: g.html + `<p>Under this one: ${under.map(([c]) => c.if ? 'a gate' : `<button class="tl" data-t="move:${c.move}">${title(c.move)}</button>`).join(', ')}.</p>` } }
    const c = rule.explain(key, d, s), f = F[s], o = F[other(s)], now = { 'f:my_hp': f.hp, 'f:opp_hp': o.hp, 'f:my_stamina': f.st, 'f:opp_stamina': o.st, 'f:my_power': f.power + 1 + 'k', 'f:opp_power': o.power + 1 + 'k' }[key]
    return c && now !== undefined && phase !== 'end' ? { ...c, html: `<p class="now2">Now <b>${now}</b></p>` + c.html } : c
  }
  dressIcons(document); const hints = tips($('arena'), explain)

  /* ---------- playback ---------- */
  const SPEEDS = [.25, .5, 1, 2], PACE = .5 // the fight's own clock runs at half a second per second at 1x
  let final = false, M = null, ri = 0, bi = -1, t = 0, dur = 1.3, phase = 'wait', speed = 1, turns = false, skip = false, held = false, paused = false, last = 0, clock = 0, stop = 0, slow = 1, cued = {}, boomed = false, tale = []
  let shake = 0, flash = 0, inv = 0, punch = 0, dark = 0, lines = 0, cheer = 0, bubbles = [], pops = [], timers = []
  const kickP = V3(), kickV = V3() // a spring that the blows push the camera with
  const camP = V3(0, 4, 16), camL = V3(0, 2, 0), wantP = V3(), wantL = V3()
  rule.ready.then(() => { if (M && M.rounds[ri] && phase !== 'wait') decks(M.rounds[ri]) }).catch(() => { })
  const after = (sec, fn) => timers.push({ l: sec, fn }), cue = (k, at, fn) => { if (!cued[k] && t >= at) { cued[k] = 1; fn() } }
  function pop(s, p, cls = '', color = '#fff', size = 34, life = 1) { const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = s; el.style.color = color; $('pops').append(el); if (pops.length > 22) pops.shift().el.remove(); pops.push({ el, p: p.clone(), l: life, life, size, rot: rnd(5, -5), rise: rnd(1.5, .8) }) }
  /* ---------- what the mice shout ---------- */
  let squeaks = [], quiet = 0; const said = new Set() // no joke twice until all of them were heard
  const spot = q => pv.set(q.x, (q.top ?? q.y) + (q.sign ? 2.6 : 1.05), q.z).project(camera)
  /** The part of the screen a fighter covers. */
  const outline = f => { const p = (f.j.head ? ['head', 'h1', 'h2', 'k1', 'k2', 'f1', 'f2'] : []).map(k => world(f, k).project(camera)); return p.length ? { l: Math.min(...p.map(q => q.x)) - .03, r: Math.max(...p.map(q => q.x)) + .03, t: p[0].y + .24 } : { l: 9, r: 9, t: 9 } }
  /** A mouse whose bubble covers nobody: inside the picture, away from both fighters, the bars and the cards. */
  function seatFor(side, u) {
    const W = stage.clientWidth, H = stage.clientHeight, bodies = SIDES.map(s => outline(F[s])), near = [Math.min(210, W * .4) / W, 60 / H * 2], used = squeaks.map(q => { const p = spot(q.seat); return [p.x, p.y] }), roof = 1 - ($('hud').offsetHeight + 46) / H * 2
    const free = mice.seats.filter(q => { if (q.sign || side && q.team !== side) return false; const p = spot(q), x = p.x, y = p.y; return p.z < 1 && Math.abs(x) < (y < .1 ? .5 : .82) && y < roof && y > -.35 && bodies.every(h => x + near[0] < h.l || x - near[0] > h.r || y - .02 > h.t) && used.every(h => Math.abs(h[0] - x) > near[0] * 2.1 || Math.abs(h[1] - y) > near[1] * 1.7) }); return free.length ? free[Math.floor(u * free.length)] : side ? seatFor(null, u) : null
  }
  function squeak(text, side, u, life = 1.7) { let seat = seatFor(side, u), top = false; if (!seat) { if (stage.clientWidth > 700) return false; seat = mice.seats[88 + Math.floor(u * 5) * 3 - 6]; top = true } /* a phone has no free spot beside the fighters: then it comes from above their heads */ if (stage.clientWidth <= 700) { squeaks.forEach(q => q.el.remove()); squeaks = [] } const el = document.createElement('div'); el.className = 'squeak'; el.textContent = text; $('pops').before(el); seat.talk = .7; squeaks.push({ el, seat, side, u, top, l: life * Math.max(1, speed), life: life * Math.max(1, speed) }); return true }
  const hushMice = () => { squeaks.forEach(q => q.el.remove()); squeaks = []; quiet = 0 }
  /** Picks what is worth shouting about after beat i. Big moments always, small ones now and then, never two beats of small talk in a row. */
  function chatter(i) {
    const r = M.rounds[ri], u = dice(M.match, ri, i, 'talk'), list = remarks({ r, i, n: { a: short('a'), b: short('b') }, move: m => title(m), mood: { a: mood(r, i, 'a'), b: mood(r, i, 'b') }, pick: l => { const x = l.filter(q => !said.has(q)), y = x.length ? x : l; return y[Math.floor(u() * y.length)] } }), best = list[0]; quiet--; if (!best || sound.hush) return
    const loud = best.w >= .9; if (!loud && (quiet > 0 || u() > best.w + .15)) return; if (squeaks.length) { squeaks.forEach(q => q.l = Math.min(q.l, .12)) } if (squeak(best.text, best.side, u())) { quiet = 2; said.add(best.text); if (said.size > 70) said.clear() } const next = list[1]; if (next && next.w >= .9 && stage.clientWidth > 700) after(.22, () => squeak(next.text, next.side, u()))
  }
  function clear() { hushMice(); final = false; take.list = []; take.route = null; pops.forEach(p => p.el.remove()); pops = []; $('count').className = ''; melt = 0; timers = []; tale = []; pp.forEach(p => p.l = 0); rk.forEach(r => r.l = 0);[...rings.list, ...orbs.list, ...stars.list].forEach(r => { r.l = 0; r.m.visible = false }); craters.list.forEach(c => c.m.visible = false); shake = flash = inv = punch = lines = stop = 0; kickP.set(0, 0, 0); kickV.set(0, 0, 0); for (const s of SIDES) F[s].struck = 0 }
  const put = (id, h) => { const el = $(id); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h } }, line = (a, b = '') => put('msg', a ? `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}` : '')

  async function poll() {
    try {
      M = await get(`/api/match/${mid}/replay`); M.old = M.rounds.length > 0 && !M.rounds.some(r => r.beats.some(b => b.a.stall || b.b.stall)); await rule.use(M.start, M.old)
      for (const s of SIDES) if (M[s]) { F[s].name = M[s].name; paint(s, s === 'b' ? apart(M.a.color, M.b.color) : M.a.color); $('n' + s).textContent = M[s].name; $('v2' + s).textContent = short(s) }
      if (M.b) mice.dress({ a: short('a'), b: short('b') }, { a: F.a.color, b: F.b.color })
      document.title = M.b ? `${M.a.name} vs ${M.b.name} | The Big Cheese` : 'The Big Cheese'
      const tabs = M.rounds.length + M.status; if ($('jump').dataset.k !== tabs) $('jump').dataset.k = tabs, $('jump').innerHTML = M.rounds.map((r, i) => `<button data-i="${i}" data-t="round" aria-label="Round ${i + 1}">${i + 1}</button>`).join('') + (M.status === 'done' ? `<button data-i="end" data-t="crown" aria-label="Finale">${icon('crown')}</button>` : ''); mark()
      if (phase === 'wait') { if (M.rounds.length > ri) begin(ri); else if (M.status === 'done') ending() }
    } catch (e) { if (e.message === '404') { phase = 'missing'; return } }
    if (!M || M.status !== 'done') setTimeout(poll, 1500)
  }
  const done = {}
  const mark = () => document.querySelectorAll('#jump button').forEach(b => { const q = M.rounds[+b.dataset.i], known = q && done[b.dataset.i]; b.classList.toggle('wa', !!known && q.winner === 'a'); b.classList.toggle('wb', !!known && q.winner === 'b'); b.classList.toggle('ko', !!known && q.ko); b.classList.toggle('on', phase === 'end' ? b.dataset.i === 'end' : phase !== 'wait' && +b.dataset.i === ri) })
  function reset(s, x) { const f = F[s]; Object.assign(f, { ev: null, stunned: false, limit: false, x, z: 0, fly: false, air: false, spin: 0, flip: 0, key: null, shove: null, loose: 0, headAt: null, held: null, aim: null, floor: 'down', floorT: 1, reach: 0, sup: 0, lay: null, yaw: s === 'a' ? 0 : Math.PI, hit: null, fall: null, flinch: null, push: null, now: null, out: [], in: [], stance: null, mood: null, cheesed: false }); f.P.set(X(x), 0, 0); f.to = f.P.clone(); f.drift = V3(); f.roam = V3(); f.q = posed('idle'); f.trail.length = 0; f.feet.forEach(q => { q.w = 0; q.k = 1 }) }
  function begin(i) {
    ri = i; bi = -1; t = 0; skip = held = false; phase = 'intro'; slow = 1; cued = {}; bubbles = []; clear(); setScene(i % 6); big.visible = dragon.visible = rays.visible = false; const r = M.rounds[i]
    for (const s of SIDES) { reset(s, s === 'a' ? 4 : 8); Object.assign(F[s], { hp: 100, st: 4, power: r.beats[0]?.[s].power == null ? 0 : i, rich: r.beats[0]?.[s].power != null }); if (r.taunts[s]) bubbles.push({ s, text: r.taunts[s] }) }
    decks(r); mark(); sound.music(paused ? 0 : i + 1); sound.heat(0); sound.energy(0); sound.play('gong')
  }
  const piped = r => ['a', 'b'].some(s => r.decks[s].some(c => c.at)) || !!r.beats[0]?.a.path
  let nets = null
  function decks(r) {
    if (!piped(r)) { nets = null; return oldDecks(r) } nets = { a: [], b: [] }
    for (const s of SIDES) {
      const n = new Set(r.decks[s].map(c => c.at)).size; $('d' + s).innerHTML = `<h2><span>${esc(F[s].name)}</span><span class="could" id="q${s}" data-t="next"></span></h2><div class="scroll"><div class="full"></div></div>`; $('c' + s).innerHTML = '<div class="hand small"></div><div class="next" data-t="next" id="k' + s + '"></div><div class="play"></div>'
      nets[s] = [makeBoard($('d' + s).querySelector('.full'), r.decks[s], { start: `<b>START</b>${art('scrap')}${rule.stats('scrap')}`, html: (c, i) => card(c, i, c.round === r.round ? 'new' : '') }), makeBoard($('c' + s).querySelector('.small'), r.decks[s], { mini: true, start: art('scrap'), html: (c, i) => c.if ? `<i class="gate" data-i="${i}" data-t="card">${icon('gate')}</i>` : `<i class="k-${KIND[c.move]}" data-i="${i}" data-t="card">${art(c.move)}</i>` })]
      nets[s].count = n
    }
  }
  function oldDecks(r) { for (const s of SIDES) { const n = r.decks[s].length; $('d' + s).innerHTML = `<h2><span>${esc(F[s].name)}</span><span>${n} card${n === 1 ? '' : 's'}</span></h2><div class="grid">${r.decks[s].map((c, i) => card(c, i, c.round === r.round ? 'new' : '')).join('') || '<p>No cards yet.</p>'}</div>`; $('c' + s).innerHTML = `<div class="hand">${r.decks[s].map((c, i) => `<i class="k-${KIND[c.move] || 'move'}" data-i="${i}" data-t="card">${art(c.move)}</i>`).join('')}</div><div class="play"></div>` } }
  function mark1(s, e) {
    if (nets) { if (!e) { $('c' + s).querySelector('.play').innerHTML = ''; nets[s]?.forEach(n => n.paint()) } return }
    const d = $('d' + s), c = $('c' + s), i = e?.card; document.querySelectorAll(`#d${s} .hot,#c${s} .hot`).forEach(x => x.classList.remove('hot')); const slot = c.querySelector('.play'); if (!slot) return
    if (!e) return slot.innerHTML = ''; if (i != null) { const x = d.querySelector(`[data-i="${i}"]`); x?.classList.add('hot'); if (x) x.parentElement.scrollTop = x.offsetTop - x.parentElement.offsetTop - 60; c.querySelector(`.hand [data-i="${i}"]`)?.classList.add('hot') }
    const src = i == null ? null : M.rounds[ri].decks[s][i]; slot.innerHTML = src ? card(e.via ? { ...src, move: e.move, when: [`after ${title(src.move)}`], then: null, else: null, name: '' } : src, i, 'show' + (e.via ? ' via' : '')) : `<div class="cd k-${e.move === 'stunned' ? 'guard' : 'move'} show none"><header><b>${title(e.move)}</b></header>${art(e.move === 'stunned' ? 'kneel' : e.move)}<div class="if"><span class="any">${e.move === 'stunned' ? 'loses this beat' : 'no card fits'}</span></div></div>`
    if (e.via) slot.insertAdjacentHTML('afterbegin', `<div class="combo ${e.via === 'then' ? 'y' : 'n'}">${e.via === 'then' ? 'COMBO!' : 'PLAN B'}</div>`)
  }
  const ATT = e => ['hit', 'blocked', 'parried', 'dodged', 'stuffed', 'whiff'].includes(e.result), melee = e => MELEE.includes(e.move), touch = e => melee(e) && TOUCH.includes(e.result)
  function next() {
    const r = M.rounds[ri]; bi++; t = 0; skip = held = false; slow = 1; cued = {}; tempers(bi - 1) // the caption stays, like a subtitle, until the next one replaces it
    if (bi >= r.beats.length) { phase = 'outro'; dur = 1; mark1('a'); mark1('b'); best(r); done[ri] = 1; mark(); for (const s of SIDES) { const f = F[s]; f.ev = null; f.spin = f.flip = 0 } sound.heat(0); if (r.ko) sound.play('cheer'); else { sound.music(0); sound.play('decision'); after(1.55, () => { sound.play(r.winner ? 'cheer' : 'gong') }) } if (r.winner) for (let i = 0; i < r.prize + r.bonus; i++) after((r.ko ? .3 : 1.7) + i * .16, () => { sound.play('wedge', i); burst(V3(F[r.winner].P.x, 5, 0), 16, [GOLD, '#ff9f1c'], 5) }); return }
    if (nets) { for (const s of SIDES) { F[s].ev = null; F[s].spin = F[s].flip = 0 } ways(); tripEnd = Math.max(tripEnd, countdown()); return } fight()
  }
  /** Where the spark waits: the card of the last beat that was not lost to a stun, and whether that move worked. */
  function waits(s, n = bi) { const b = M.rounds[ri].beats, o = other(s); for (let k = n - 1; k >= 0; k--) { const e = b[k][s]; if (e.move === 'stunned') continue; const p = b[n]?.[s].path?.[0]; return [e.card, p?.card === e.card && e.card != null ? p.exit !== 'miss' : true] } return [null, true] }
  /** Why the spark came back to START, in a few words. */
  function reason(s, e) {
    const why = (e.path || []).filter(q => q.why), deck = M.rounds[ri].decks[s]; if (!why.length) return 'no move on this way'; const q = why.find(q => /stamina/.test(q.why)) || why[0], n = title(deck[q.card].move)
    return /stamina/.test(q.why) ? `too tired for ${n}` : /guarded/.test(q.why) ? 'no guard twice in a row' : /uses/.test(q.why) ? `${n} is used up` : /lane/.test(q.why) ? `no free lane to ${n}` : `already flying`
  }
  const could = (s, n) => { const [from, worked] = waits(s, n), net = nets[s][0], can = M.rounds[ri].beats[n][s].could, near = net.reach(from, worked, can), deck = M.rounds[ri].decks[s]; return { from, near, text: (can || [...near.cards]).map(i => term(i == null ? 'scrap' : deck[i].move)).filter((x, i, a) => a.indexOf(x) === i).join(' or ') || term('scrap'), start: !can || can.includes(null) } }
  let trip = {}, tripEnd = 0
  const NAMELESS = { level: 0, n: 0, limit: 3 }
  /** How cross the crowd is with a fighter after beat i. Level 1 grumbles, 2 shouts, 3 has cheese in hand: the next passive beat gets it. */
  function mood(r, i, s) {
    const e = r.beats[i]?.[s]; if (!e) return NAMELESS; let n = e.stall || 0, limit = e.patience ?? 3
    if (M.old) { limit = i + 1 > 11 ? 0 : 2; for (let k = i; k >= 0; k--) { const q = r.beats[k][s]; if (q.move === 'stunned') continue; if (['hit', 'blocked', 'parried', 'dodged', 'stuffed', 'parry', 'slipped'].includes(q.result)) break; n++ } } // matches from before the crowd told us
    return { n, limit, level: !n ? 0 : n >= limit ? 3 : n >= 2 ? 2 : 1 }
  }
  /** Moods after beat i, and whether somebody still wears the cheese they were given. It comes off with the first real attack. */
  function tempers(i) { const r = M.rounds[ri]; for (const s of SIDES) { const f = F[s]; f.mood = mood(r, i, s); f.cheesed = false; for (let k = i; k >= 0 && mood(r, k, s).n; k--) if (r.beats[k][s].boo) { f.cheesed = true; break } } }
  const heat = () => phase === 'beat' || phase === 'route' ? M.rounds[ri].beats[bi]?.heat || 1 : 1
  /** The finale of a round: the last four beats count down on screen, overtime has its own banner. */
  function countdown() {
    const n = bi + 1, h = heat(), low = Math.min(F.a.hp, F.b.hp); sound.energy(low < 30 ? 3 : low < 65 ? 2 : bi > 1 ? 1 : 0); if (h <= 1) { sound.heat(0); return 0 } const over = n > 16, left = 17 - n, first = n === 13 || n === 17
    $('count').innerHTML = over ? `<small>${first ? 'Nobody fell' : 'Still standing'}</small><b class="ot">OVERTIME</b>` : `<small>${first ? 'MELTDOWN' : left === 1 ? 'Last beat' : 'Finish it'}</small><b>${left}</b>`
    const wait = paused ? 0 : sound.strike(over ? 5 : 5 - left, first), later = wait * speed * PACE // the number appears on the strike
    $('count').className = ''; $('count').style.animationDelay = wait.toFixed(3) + 's'; void $('count').offsetWidth; $('count').className = first ? 'go long' : 'go'; after(later, () => { cheer = Math.max(cheer, .6); if (!calm) { shake = Math.max(shake, first ? .4 : .18); punch = Math.max(punch, .4) } })
    return later + (first ? 1.7 : .85)
  }
  function ways() { // The sparks run through the pipes before the blow: gates first, then the move.
    phase = 'route'; t = 0; tripEnd = Math.max(0, ...SIDES.map(s => F[s].lay != null && !F[s].stunned && F[s].hp > 0 ? .84 - F[s].lay : 0)); const b = M.rounds[ri].beats[bi]
    for (const s of SIDES) { const e = b[s], c = could(s, bi); if (e.move === 'stunned') { trip[s] = null; say(s, 'Stunned: loses this beat'); nets[s].forEach(n => { n.paint({ now: c.from }); n.go(c.from == null ? n.home : n.mid(c.from)) }); continue } say(s, 'Next: ' + c.text); trip[s] = { done: 0, lit: new Map, pipes: new Set, near: c.near, start: c.start && 'near', get r() { return nets[s].map(n => n.route(e.path || [], c.from)) } }; const legs = trip[s].r[0]; let at = legs.some(q => q.exit != null && !q.why) ? .14 : .05; trip[s].at = legs.map((q, i) => i ? at += HOP : at); trip[s].go = trip[s].at.slice()
      let gates = 0; legs.forEach((q, i) => { const rest = q.card == null || q.exit == null || !i ? 0 : q.why ? .1 : gates++ ? .22 : .42; if (rest) { trip[s].go[i] += rest; for (let n = i + 1; n < legs.length; n++) { trip[s].at[n] += rest; trip[s].go[n] += rest } } }); tripEnd = Math.max(tripEnd, trip[s].at.at(-1)); nets[s].forEach((n, k) => { n.paint({ start: c.start && 'near', near: c.near, now: c.from }); n.go(trip[s].r[k][0].p) }) }
  }
  const say = (s, html) => { for (const id of ['q', 'k']) { const el = $(id + s); if (el && el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html } } }, term = m => `<span class="tm" data-t="move:${m}">${title(m)}</span>`
  const HOP = .06 // seconds per pipe; the spark rests on a gate long enough to read it
  function travelSpark() {
    const b = M.rounds[ri].beats[bi]
    for (const s of SIDES) {
      const T = trip[s]; if (!T) continue; const legs = T.r, last = legs[0].length - 1, k = Math.max(0, T.at.findLastIndex(x => x <= t))
      if (t >= T.at[0]) for (; T.done <= k; T.done++) {
        const q = legs[0][T.done]; if (q.key) T.pipes.add(q.key); if (q.start) T.pipes.add('s'); if (q.card != null) { T.lit.set(q.card, q); const c = M.rounds[ri].decks[s][q.card]; $('c' + s).querySelector('.play').innerHTML = (q.why ? `<div class="combo n">${esc(q.why.replace(/, had.*/, ''))}</div>` : '') + card(c, q.card, 'show', c.if ? q.exit : null, q.saw); if (c.if) sound.play('gate', q.exit === 'else' ? 0 : q.exit + 1) }
        const done = q.card != null && q.exit == null; nets[s].forEach(n => n.paint({ start: done ? null : T.start, near: done ? null : T.near, lit: T.lit, pipes: T.pipes, now: done ? q.card : null }))
      }
      const v = k < last ? cl((t - T.go[k]) / HOP) : 0; legs.forEach((r, n) => { const p = r[k].p, q = r[k + 1]; nets[s][n].go(q ? q.jump ? p : [p[0] + (q.p[0] - p[0]) * v, p[1] + (q.p[1] - p[1]) * v] : p) })
    }
    return t > tripEnd + .08
  }
  let score = { list: [], at: {}, end: .6, last: .3 }, played = 0, closed = false
  function fight() {
    const r = M.rounds[ri]; t = 0; cued = {}; phase = 'beat'; closed = false; played = 0; dur = SPAN
    watched[ri] = Math.max(watched[ri] ?? -1, bi - 1)
    if (nets) for (const s of SIDES) { const e = r.beats[bi][s]; const down = e.move === 'stunned'; if (e.move === 'scrap' || down) { nets[s].forEach(n => n.paint({ start: !down && 'now', lit: trip[s]?.lit, pipes: trip[s]?.pipes, now: down ? could(s, bi).from : null })); $('c' + s).querySelector('.play').innerHTML = `<div class="cd k-${down ? 'guard' : 'start'} show ${down ? 'none' : ''}" data-t="${down ? 'stunned' : 'start'}"><header><b>${title(e.move)}</b>${down ? '' : '<i>START</i>'}</header>${art(down ? 'kneel' : e.move)}${down ? '' : rule.stats(e.move)}<div class="if"><span class="any">${down ? 'loses this beat' : reason(s, e)}</span></div></div>` } say(s, down ? 'Stunned' : 'Plays ' + term(e.move) + (e.move === 'scrap' ? ': ' + reason(s, e) : '')) }
    const b = r.beats[bi]; score = compose(b, r.beats[bi - 1], [M.match, ri, bi].join())
    for (const s of SIDES) { const f = F[s]; Object.assign(f, { ev: b[s], spin: 0, flip: 0, hit: null, fall: null, now: null, held: null, mark: null, combo: 0, smearOf: null, dice: dice(M.match, ri, bi, s), out: score.list.filter(c => c.by === s && c.limb), in: score.list.filter(c => c.to === s), H: score.at[s] ?? .3 }); mark1(s, b[s]) } plan()
    final = r.ko && bi === r.beats.length - 1; direct(); if (SIDES.some(s => b[s].via === 'then')) sound.play('chain')
  }
  /** Round result on screen: the card that did the most damage for each side. */
  /** The beats of this round. Only beats you have watched show what happened, so nothing is given away. */
  const watched = {}
  function track() {
    const r = M.rounds[ri], n = Math.max(16, r.beats.length > 16 && (watched[ri] ?? -1) >= 15 ? 20 : 16), seen = watched[ri] ?? -1, key = [ri, n, seen, bi, phase === 'outro', phase === 'intro'].join(); if ($('track').dataset.k === key) return; $('track').dataset.k = key
    $('track').style.setProperty('--n', n); $('track').innerHTML = Array.from({ length: n }, (_, i) => {
      const b = r.beats[i], known = b && i <= seen, bar = s => known && b[s].dmg ? `<i class="${s}" style="height:${Math.min(46, 9 + b[s].dmg * .8)}%"></i>` : known && b[other(s)].boo ? `<i class="${s} crowd" style="height:${Math.min(46, 9 + b[other(s)].boo * .8)}%"></i>` : '', ko = known && r.ko && i === r.beats.length - 1, tip = known ? `Beat ${i + 1}: ${SIDES.map(s => `${F[s].name} ${title(b[s].move)}${b[s].dmg ? ' −' + b[s].dmg : ''}${b[s].boo ? ' (booed −' + b[s].boo + ')' : ''}`).join(' · ')}` : `Beat ${i + 1}`
      return `<button data-b="${i}" class="${i === bi && phase !== 'intro' && phase !== 'outro' ? 'now' : ''} ${known ? 'seen' : ''} ${i > 11 ? 'melt' : ''} ${i > 15 ? 'extra' : ''}" ${seen >= r.beats.length - 1 && !b ? 'disabled' : ''} data-t="beat" aria-label="${esc(tip)}">${bar('a')}${bar('b')}${ko ? '<em>K.O.</em>' : ''}<u>${i + 1}</u></button>` }).join('')
  }
  function best(r) {
    if (nets) for (const s of SIDES) { say(s, 'Round result'); nets[s].forEach(n => n.paint()) }
    for (const s of SIDES) {
      const sum = r.decks[s].map(() => 0); r.beats.forEach(b => { if (b[s].card != null) sum[b[s].card] += b[s].dmg }); const top = Math.max(0, ...sum), i = sum.indexOf(top), slot = $('c' + s).querySelector('.play')
      if (slot && top) slot.innerHTML = `<div class="combo y">BEST CARD −${top}</div>` + card(r.decks[s][i], i, 'show')
    }
  }
  /** Works out where each fighter goes this beat: start, stand, contact point, end. Paths are continuous from beat to beat. */
  function plan() {
    const p = M.rounds[ri].beats[bi - 1]
    for (const s of SIDES) { const f = F[s], e = f.ev; f.from = f.P.clone(); f.aloft = e.move === 'fly' || f.fly && !e.dive && e.move !== 'stunned'; f.mid = V3(X(e.at ?? e.x), f.aloft ? FLY : 0, (e.z || 0) * LZ); f.to = V3(X(e.x), e.air ? FLY : 0, (e.z || 0) * LZ); f.fly = !!e.air; f.drift = V3() }
    // One tile apart is closer than two guards are long: give the bodies a little room.
    for (const k of ['mid', 'to']) { const a = F.a[k], b = F.b[k], w = b.clone().sub(a).setY(0), l = w.length(), room = 2.5; if (l < room && Math.abs(a.y - b.y) < 1) { if (l < .01) w.set(F.a.face, 0, 0); w.normalize().multiplyScalar((room - l) / 2); a.sub(w); b.add(w) } }
    // Every striker stands exactly where the limb of the first contact reaches: both poses are known, so the distance follows from them.
    for (const s of score.first === 'b' ? ['b', 'a'] : SIDES) {
      const f = F[s], o = F[other(s)], c = f.out.find(q => q.kind !== 'miss'); f.con = f.mid.clone(); if (!melee(f.ev)) continue; const second = score.both && s !== score.first, foe = second ? o.con : o.mid, d = f.mid.clone().sub(foe).setY(0); if (d.lengthSq() < .01) d.set(-f.face, 0, 0); d.normalize()
      if (!c) { f.con.addScaledVector(d, f.ev.result === 'stuffed' ? -.3 : -.9); continue }
      const waits2 = melee(o.ev) && o.ev.result === 'hit' && score.both && !second // the rival is still coiled for its own blow
      const gapOf = q => {
        const [n, tw] = blow(q), J = joints(posed(n, tw)), mine = J[q.limb], [m, tw2, mod] = q.kind === 'block' ? ['brace', 6 + q.side * 14] : q.kind === 'caught' ? ['parry1', -30] : waits2 ? [o.ev.move + '0', 0] : q.move === 'sweep' ? ['idle', 0] : takes(q), his = joints(posed(m, tw2).map((v, i) => v + (mod?.[i] || 0))), at = q.part === 'chest' ? his.neck.clone().lerp(his.hip, .35) : his[q.part]
        // An arm that reaches up or down covers less ground: the distance follows from its length and the height difference.
        const leg = q.limb[0] === 'f', root = J[leg ? 'hp1' : 'sh' + q.limb[1]], len = (leg ? 81 : 64) * U * .97, dy = at.y - root.y, far = q.move === 'grab' ? mine.x : root.x + Math.sqrt(Math.max(.12, len * len - dy * dy))
        // Whatever the arm could reach, two heads and chests need their own room.
        const X1 = core(J), X2 = core(his); let room = 0; for (const p of X1) for (const w of X2) { const R = p.r + w.r + .05, h = R * R - (p.y - w.y) ** 2 - (p.z + w.z) ** 2; if (h > 0) room = Math.max(room, p.x + w.x + Math.sqrt(h)) }
        return { gap: Math.max(room, { uppercut: .8, grab: 1.1, scrap: 1.15, jump_kick: 1 }[q.move] || (q.part === 'head' ? 1.22 : 1.35), (q.move === 'jump_kick' ? mine.x : far) + at.x + THICK[q.part] + .06), y: at.y - mine.y } }
      for (const q of f.out) q.gap = gapOf(q).gap; f.dir = d.clone(); const g = gapOf(c)
      f.con.copy(foe).addScaledVector(d, c.gap); f.con.y = Math.max(f.mid.y, foe.y) - (foe.y > f.mid.y ? .35 : 0) + (f.ev.move === 'jump_kick' ? cl(g.y, .1, 1.2) : 0)
    }
  }
  function ending() { phase = 'end'; t = 0; bubbles = []; boomed = false; clear(); setScene(5); sun.color.set('#fff3d0'); hemi.color.set('#ffe9c0'); hemi.groundColor.set('#8a5aa0'); sceneI = -1; mark1('a'); mark1('b'); mark(); sound.music(0); sound.play('dragon'); for (const s of SIDES) { reset(s, s === 'a' ? 5 : 7); Object.assign(F[s], { power: 5, hp: 100 }) } }

  /* ---------- what happened, in words ---------- */
  const short = s => F[s].name.length > 18 ? F[s].name.slice(0, 17) + '…' : F[s].name
  const hurt = (n, s, d) => d ? ` <em class="dm" data-t="dmg" data-b="${n}" data-x="${s}">−${d}</em>` : '', booed = (n, s, d) => ` <em class="dm" data-t="dmg" data-b="${n}" data-x="${s}" data-k="boo">−${d}</em>`
  /** Why an attack reached nobody. p is the beat before. */
  function missed(b, p, s) {
    const o = other(s), e = b[s], v = b[o], up = q => b[q].move === 'fly' || !!p?.[q].air && !b[q].dive && b[q].move !== 'stunned'
    return v.result === 'slipped' ? 'circled away' : Math.abs((e.z || 0) - (v.z || 0)) > (e.move === 'kick' ? 1 : 0) ? 'wrong lane' : up(o) && !up(s) && ['jab', 'sweep', 'kick', 'grab', 'scrap'].includes(e.move) || v.move === 'jump_kick' && ['sweep', 'grab', 'cheese_throw'].includes(e.move) || v.move === 'fly' && e.move === 'jump_kick' ? 'rival in the air' : 'too far away'
  }
  /** The damage of one blow, step by step, as the engine worked it out. */
  function sum(d) {
    const n = +d.b, s = d.x, r = M.rounds[ri], b = r.beats[n], e = b[s], o = other(s), row = (ic, k, text, v) => `<li><span class="tl2" data-t="${k}">${icon(ic)}</span><div>${text}</div><b>${v}</b></li>`, tl = (k, t) => `<button class="tl" data-t="${k}">${t}</button>`
    if (d.k === 'boo') { const h = b.heat || 1, base = rule.data?.boo; return { icon: 'crowd', title: `−${e.boo} from the crowd`, html: `<ol class="sum">${row('crowd', 'crowd', `${tl('crowd', 'Cheese')} for stalling`, h > 1 ? Math.round(e.boo / h) : e.boo)}${h > 1 ? row('meltdown', 'meltdown', tl('meltdown', n > 15 ? 'Overtime' : 'Meltdown'), '×' + h) : ''}</ol><p class="why">${esc(F[s].name)} did not reach the rival for too many beats in a row.</p>` } }
    const c = e.calc, back = e.move === 'parry', name = tl('move:' + e.move, title(e.move)), head = { icon: 'damage', title: `−${e.dmg} for ${F[o].name}` }; if (!c) return { ...head, html: `<p>${name} by ${esc(F[s].name)}. This match is older than the damage breakdown, so only the total was kept.</p>` }
    const lvl = (r.beats[n - 1]?.[s].power ?? ri) + 1, x = c.by, v = k => '×' + +x[k].toFixed(2), foe = title(b[o].move)
    const steps = [row('damage', 'damage', `${name}${back ? ' strikes back' : ', base damage'}`, c.base), x.power && row('power', 'power', `${tl('power', 'Power')} ${lvl}k`, v('power')), x.guard && row('shield', 'guard', `Blocked by ${tl('move:' + b[o].move, foe)}`, v('guard')), x.antiair && row('air', 'air', `Catches a ${tl('air', 'flier')}`, v('antiair')), x.open && row('power', 'move:charge', `Rival wide open: ${tl('move:' + b[o].move, foe)}`, v('open')), x.flank && row('flank', 'flank', `${tl('flank', 'Flank')}: from another lane`, v('flank')), x.dive && row('dive', 'dive', `${tl('dive', 'Dive')} from the air`, v('dive')), x.wear && row('wear', 'wear', `${tl('wear', 'Wear')}: used again too soon`, v('wear')), x.heat && row('meltdown', 'meltdown', tl(n > 15 ? 'overtime' : 'meltdown', n > 15 ? 'Overtime' : 'Meltdown'), v('heat')), c.limit && row('shield', 'damage', 'Most one blow may take', '≤' + c.limit), c.wall && row('wall', 'wall', `${tl('wall', 'Wall splat')}`, '+' + c.wall)].filter(Boolean)
    return { ...head, html: `<ol class="sum">${steps.join('')}<li class="tot"><span></span><div>Total</div><b>${e.dmg}</b></li></ol>` }
  }
  /** One fighter's side of a beat in the log: the move, what came of it, and everything that mattered. */
  function entry(r, n, s) {
    const b = r.beats[n], p = r.beats[n - 1], o = other(s), e = b[s], v = b[o], tag = (k, t, c = '') => `<span class="tg ${c}" data-t="${k}">${t}</span>`, d = hurt(n, s, e.dmg)
    const what = e.move === 'stunned' ? 'loses the beat' : { hit: 'hits' + d, blocked: 'is blocked' + d, parried: 'is countered', parry: 'strikes back' + d, dodged: 'is dodged', stuffed: 'is beaten to it', whiff: 'misses: ' + missed(b, p, s), slipped: 'slips away', healed: `<em class="g">+${e.hp - (p?.[s].hp ?? 100)} health</em>`, interrupted: 'is interrupted' }[e.result] || { block: v.result === 'blocked' ? 'holds' : 'nothing to block', parry: 'nothing to counter', dodge: 'steps back', dash: 'closes in', fly: 'takes off', sidestep: 'changes lane', charge: '+1 power', rest: '+1 power' }[e.move] || ''
    const tags = [e.move === 'scrap' && e.path && tag('start', reason(s, e)), e.flank && tag('flank', 'flank', 'up'), e.dive && tag('dive', 'dive', 'up'), v.splat && tag('wall', 'into the wall', 'up'), e.move === 'scrap' && e.result === 'hit' && tag('stamina', '+2 stamina', 'up'), e.limit && tag('limit', 'limit break', 'up'), e.stunned && tag('stunned', 'down next beat', 'dn'), e.boo && `<span class="tg dn"><span data-t="crowd">crowd</span>${booed(n, s, e.boo)}</span>`, r.ko && n === r.beats.length - 1 && e.hp <= 0 && tag('ko', 'K.O.', 'dn')].filter(Boolean)
    return `<div class="en ${s}" data-s="${s}"><span class="mvi k-${KIND[e.move] || 'move'}" data-t="${e.move === 'stunned' ? 'stunned' : 'move:' + e.move}">${art(e.move === 'stunned' ? 'kneel' : e.move)}</span><div><b>${term(e.move)}</b> <span class="wh">${what}</span>${tags.length ? `<div class="tgs">${tags.join('')}</div>` : ''}</div><span class="lh" data-t="f:my_hp">${icon('hp')}${e.hp}</span></div>`
  }
  /** Health of both fighters after every beat you have watched. Solid is the left fighter, dashed the right one, so color is never needed to tell them apart. */
  function graph(r, at, cur, W, H, mini) {
    const n = Math.max(16, at.length), L = mini ? 2 : 34, R = mini ? 2 : Math.min(150, W * .27), T = mini ? 3 : 14, B = mini ? 3 : 24, x = i => L + (W - L - R) * i / n, y = v => T + (H - T - B) * (1 - v / 100), hp = s => [100, ...at.map(b => b[s].hp)], line2 = s => hp(s).map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
    const lines = SIDES.map(s => `<path class="ln ${s}" d="${line2(s)}"/>`).join(''); if (mini) return `<svg width="${W}" height="${H}" aria-hidden="true"><path class="ax" d="M${L} ${H - 1.5}H${W - R}"/>${lines}</svg>`
    const ends = SIDES.map(s => ({ s, v: hp(s).at(-1), y: y(hp(s).at(-1)) })); { const [p, q] = ends, near = 17 - Math.abs(p.y - q.y); if (near > 0) { const up = p.y <= q.y ? p : q, dn = up === p ? q : p; up.y -= near / 2; dn.y += near / 2; if (up.y < T + 2) { dn.y += T + 2 - up.y; up.y = T + 2 } if (dn.y > H - B) { up.y -= dn.y - H + B; dn.y = H - B } } }
    const hits = SIDES.flatMap(s => at.map((b, i) => { const lost = hp(s)[i] - b[s].hp; return lost > 0 ? `<circle class="pt ${s}" cx="${x(i + 1)}" cy="${y(b[s].hp)}" r="${lost >= 18 ? 6 : 4}"/>` : '' })).join('')
    return `<svg width="${W}" height="${H}" role="img" aria-label="Health after each beat. ${SIDES.map(s => `${esc(F[s].name)}: ${hp(s).join(', ')}`).join('. ')}">
      <rect class="hotz" x="${x(12)}" y="${T}" width="${x(n) - x(12)}" height="${H - T - B}"/><text class="zl" x="${x(12) + 5}" y="${T + 12}">Meltdown</text>${[0, 50, 100].map(v => `<path class="${v ? 'gr' : 'ax'}" d="M${L} ${y(v)}H${x(n)}"/><text class="tk" x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}${Array.from({ length: n }, (_, i) => i + 1).filter(i => i === 1 || i % 4 === 0).map(i => `<text class="tk" x="${x(i)}" y="${H - 7}" text-anchor="middle">${i}</text>`).join('')}
      ${cur >= 0 && cur < at.length ? `<path class="cur" d="M${x(cur + 1)} ${T}V${H - B}"/>` : ''}${lines}${hits}${ends.map(e => `<path class="key ${e.s}" d="M${x(at.length) + 9} ${e.y}h16"/><text class="nl" x="${x(at.length) + 30}" y="${e.y + 4.500}"><tspan class="vl">${e.v}</tspan> ${esc(short(e.s).slice(0, 13))}</text>`).join('')}
      ${at.map((_, i) => `<rect class="hitb" data-t="beat" data-b="${i}" x="${x(i + .5)}" y="0" width="${x(1) - x(0)}" height="${H}"/>`).join('')}</svg>`
  }
  /** The fight log: every beat you have watched, the newest on top. */
  function logs() {
    const r = M.rounds[ri], seen = watched[ri] ?? -1, box = $('log'), open = box.classList.contains('open'), k = [ri, seen, bi, phase === 'intro', phase === 'outro', open, box.clientWidth, F.a.color].join(); if (box.dataset.k === k) return; box.dataset.k = k; const list = box.querySelector('.rows'), was = list.scrollHeight, top = list.scrollTop, at = r.beats.slice(0, seen + 1), cur = phase === 'intro' ? -1 : bi
    box.querySelector('.spark2').innerHTML = graph(r, at, cur, 128, 30, true); if (open) box.querySelector('.graph').innerHTML = graph(r, at, cur, Math.max(280, box.querySelector('.graph').clientWidth), 190)
    box.querySelector('.tot').innerHTML = SIDES.map(s => { const best = at.reduce((m, b) => b[s].dmg > (m?.[s].dmg || 0) ? b : m, null); return `<span data-s="${s}"><i class="dot2 ${s}"></i> ${esc(short(s))}: <b>${at.reduce((n, b) => n + b[s].dmg, 0)}</b> damage${best ? `, best ${term(best[s].move)}${hurt(at.indexOf(best), s, best[s].dmg)}` : ''}</span>` }).join('')
    list.innerHTML = at.map((b, n) => `<div class="lg ${n === bi && phase !== 'outro' && phase !== 'intro' ? 'now' : ''} ${b.heat ? 'hot' : ''}">${entry(r, n, 'a')}<button data-b="${n}" data-t="beat" aria-label="Go to beat ${n + 1}">${n + 1}</button>${entry(r, n, 'b')}</div>`).reverse().join('') || '<p class="none">Every blow shows up here as it lands.</p>'; if (top > 4) list.scrollTop = top + list.scrollHeight - was
  }
  function story(b) {
    const out = []; for (const s of SIDES) {
      const o = other(s), e = b[s], v = b[o], n = `<b class="${s}">${esc(short(s))}</b>`, m = `<b class="${o}">${esc(short(o))}</b>`, mv = term(e.move), lost = v.dmg ? '' : '', D = hurt(bi, s, e.dmg)
      if (e.result === 'hit') { const how = e.flank && ['block', 'parry'].includes(v.move) ? ` goes around ${m}'s guard` : e.flank ? ' lands from the side' : e.dive ? ' dives in and lands' : e.move === 'grab' && ['block', 'parry'].includes(v.move) ? ' breaks the guard' : v.move === 'charge' || v.move === 'rest' ? ` punishes ${m}'s power-up` : v.result === 'stuffed' ? ` beats ${m}'s ${title(v.move)}` : v.result === 'hit' ? ' trades blows' : ' lands'; out.push(`${n} ${mv}${how}${v.splat ? ' into the wall' : ''}${D}`) }
      else if (e.result === 'blocked') out.push(`${m} shields against ${n}'s ${mv}${D}`)
      else if (e.result === 'parry') out.push(`${n} counters ${m}'s ${title(v.move)}${D}`)
      else if (e.result === 'dodged') out.push(`${m} vanishes from ${n}'s ${mv}`)
      else if (e.result === 'whiff') out.push(`${n} ${mv} misses: ${missed(b, M.rounds[ri].beats[bi - 1], s)}`)
      else if (e.result === 'healed') out.push(`${n} eats magic cheese <em class="g">+${e.hp - F[s].hp}</em>`)
      else if (e.result === 'interrupted') out.push(`${n}'s snack is ruined`)
      else if ((e.move === 'charge' || e.move === 'rest') && !v.dmg) out.push(`${n} powers up`)
      else if (e.move === 'fly' && e.air) out.push(`${n} takes to the sky`)
      if (e.boo) out.push(`The crowd pelts ${n} for stalling${booed(bi, s, e.boo)}`)
      if (!e.boo && mood(M.rounds[ri], bi, s).level === 3) out.push(`Last warning for ${n}: attack or get cheesed`)
      if (e.limit) out.push(`${n} breaks the limit!`)
    } if (!out.length) out.push(SIDES.map(s => `<b class="${s}">${esc(short(s))}</b> ${title(b[s].move)}`).join(' · ')); return out.slice(0, 3)
  }

  /* ---------- impact ---------- */
  const weight = dmg => cl(Math.sqrt(Math.max(0, dmg - 3) / 42)), panOf = p => cl(pv.copy(p).project(camera).x, -1, 1) * .6 // 5 damage is .2, 10 is .4, 18 is .6, 30 is .8, 45 is 1
  /** One landed blow. Everything grows with its weight h: freeze, camera, light, sparks and sound. d is the direction of the force. */
  function slam(p, h, color, d, move, side, big = h >= .59, small = false) {
    if (small) { burst(p, 9, [color, '#ffffff', GOLD], 9); spray(p, d, 6, ['#ffffff', color], 13); star(p, color, 1.5, .09); shake = Math.max(shake, .1); stop = Math.max(stop, .028); if (!calm) { kickV.addScaledVector(d, 6); punch = Math.max(punch, .22) } cheer = Math.max(cheer, .3); return sound.play('impact', { move, h, side }, panOf(p)) }
    const bigHit = big, floor = V3(p.x, .1, p.z), n = Math.round(8 + h * 34); burst(p, n, [color, '#ffffff', GOLD], 9 + h * 12); spray(p, d, Math.round(4 + h * 15), ['#ffffff', color, GOLD], 11 + h * 17); star(p, color, 1.1 + h * 2.3, .07 + h * .05); if (h > .35) orb(p, color, 1 + h * 3, .24 + h * .2); ring(p, '#ffffff', 1.4 + h * 4.4, { life: .24 + h * .24 }); if (p.y < 3 && h > .3) ring(p, color, 1.5 + h * 8.5, { flat: true, life: .35 + h * .35 })
    if (p.y < 3.4) { debris(floor, Math.round(h * 26), 3 + h * 7); if (bigHit) crater(p.x, .8 + h * 1.6, p.z); if (h > .45 && !calm) for (let i = 0; i < 18; i++) { const a = rnd(TAU), v = 3 + h * 6; spark(V3(p.x, .15, p.z), V3(Math.cos(a) * v, rnd(1.2, .2), Math.sin(a) * v), '#c9b79d', rnd(.8, .35), rnd(.7, .35), 0, 3.4) } }
    shake = Math.max(shake, .08 + h * .72); stop = Math.max(stop, .045 + h * .15); punch = Math.max(punch, .15 + h); if (!calm) kickV.addScaledVector(d, 5 + h * 26); if (bigHit) { inv = .05; flash = Math.max(flash, .06 + h * .12); lines = h }
    flashLight.position.copy(p); flashLight.position.z += 4; flashLight.color.set(color); flashLight.intensity = 10 + h * 38; cheer = Math.max(cheer, .3 + h); sound.play('impact', { move, h, side }, panOf(p)); if (h > .78) after(.36, () => sound.play('ooh'))
  }
  /** The pose that delivers a contact. */
  function blow(c) { const T = TWIST[c.move] || [0, 0]; if (c.move === 'jab') return c.last ? c.limb === 'h2' ? ['cross', -52] : ['hook', 50] : c.part === 'chest' ? c.limb === 'h2' ? ['low2', -38] : ['low', 36] : c.limb === 'h2' ? ['jab2', -36] : ['jab', 38]; return [c.move, T[1]] }
  /** The pose of a body that takes it: where it hits, from which side, and how worn out it already is. */
  function takes(c) {
    if (c.move === 'uppercut') return ['chin', 0]; if (c.move === 'sweep') return ['trip', 0]; const tired = Math.min(1, c.i / 3), w = cl(c.n / 14, .35, 1)
    if (c.part === 'chest') return [c.move === 'grab' || c.move === 'kick' ? 'gut' : 'fold', c.side * -24, [8 * w, -6 * w, -20 * tired, 0, -16 * tired, 0, 0, 0, 0, 0, 0, 10 * w]]
    return [c.last ? 'stagger' : 'reel', c.side * (30 + 26 * w), [-8 * w, 0, -26 * tired, 0, -22 * tired, 0, 0, 0, 0, 0, 0, -10 * w]] // the guard drops as the punches add up
  }
  /** Is this fighter still going to strike? Then it takes hits without losing its wind-up. */
  const armed = f => f.ev && melee(f.ev) && f.ev.result !== 'stuffed' && f.out.some(q => q.t > t + .001 && q.kind === 'hit')
  /** One contact of the score: the only place where a blow becomes damage, light, sound and pain. */
  function strike(c) {
    const r = M.rounds[ri], op = F[c.to], me = F[c.by], e = me?.ev, col = me?.color || GOLD, top = V3(op.P.x, op.P.y + 4, op.P.z), d = me ? op.P.clone().sub(me.P).setY(0).normalize() : V3(0, 0, 1); if (d.lengthSq() < .5) d.set(me?.face || 1, 0, 0)
    if (c.n) { const worst = c.ends ? op.ev.hp : 1; op.hp = Math.max(worst, op.hp - c.n); if (c.ends && op.ev.hp <= 0) op.hp = 0 }
    const h = weight(c.last ? Math.max(c.n, c.total * .85) : c.n) * (c.last ? 1 : .8)
    if (c.limb && me && melee(me.ev) && c.kind !== 'miss') { const [n, tw] = blow(c); me.now = c; strikeNow(me, n, tw, null, 'c' + c.i); if (c.gap) { const w = V3().copy(me.P).sub(op.P).setY(0); if (w.lengthSq() < .01) w.set(-me.face, 0, 0); me.mark = op.P.clone().setY(me.P.y).addScaledVector(w.normalize(), c.gap); if (c.move === 'jump_kick') me.mark.y = me.con.y } else me.mark = me.P.clone() }
    if (me && (c.kind === 'hit' || c.kind === 'block')) { if (me.cheesed) { me.cheesed = false; burst(world(me, 'head'), 16, [GOLD, '#ffe98a'], 7) } fans[c.by] = Math.min(1.3, fans[c.by] + .2 + h * .8) }
    if (c.kind === 'hit') {
      const up = { uppercut: 1.1, grab: .5, sweep: -.25, jump_kick: -.1 }[c.move] ?? (c.part === 'chest' ? .05 : .2), dir = d.clone(); dir.y = e.dive ? -.8 : up; if (c.side && c.move === 'jab') dir.z += c.side * .5 * (Math.cos(me.yaw) >= 0 ? 1 : -1); dir.normalize()
      if (armed(op)) op.flinch = { t: 0, v: hurtBits(c, 1 + h * .6) }; else { const [n, tw, mod] = takes(c); op.hit = c; op.hitFrom = op.P.clone().sub(op.drift); op.lay = null; op.floor = 'down'; strikeNow(op, n, tw, mod, 'h' + c.i); if (c.of > 1) op.flinch = { t: 0, v: hurtBits(c, c.last ? .3 : .55) }; if (c.launch || c.ends && (op.ev.stunned || op.ev.hp <= 0)) op.fall = c }
      op.struck = .04 + h * .07; if (!c.launch && c.move !== 'fondue') { const far = c.last ? .2 + h * .3 : .13; op.push = op.push || V3(); op.push.addScaledVector(d, far); } // both travel: a flurry drives its victim back
      fighters(0); if (c.limb && melee(e) && c.move !== 'sweep' && me.mark) { const short = Math.min(.7, contact(me, op, c, true)); if (short > .01) { me.mark.addScaledVector(d, short); fighters(0) } } /* step in by exactly what is missing */ fighters(0); const p = c.limb && melee(e) ? (me.aim || contact(me, op, c)).clone() : c.part === 'head' ? world(op, 'head') : chest(op); slam(p, h, e.move === 'fondue' || e.move === 'cheese_throw' ? GOLD : col, dir, c.counter ? 'jab' : c.move, c.by + c.i, c.last && c.total >= 18, c.of > 1 && !c.last)
    } else if (c.kind === 'block') {
      strikeNow(op, 'brace', 6 + c.side * 14, null, 'g' + c.i); fighters(0); fighters(0); const p = c.limb && melee(e) ? (me.aim || contact(me, op, c)).clone() : V3(op.P.x + d.x * -.9, op.P.y + 2, op.P.z); op.push = (op.push || V3()).addScaledVector(d, .1 + h * .2); if (c.last) ring(p, '#9fe0ff', 2 + h); star(p, '#9fe0ff', 1.4 + h * 1.6); spray(p, d.clone().multiplyScalar(-1), 7, ['#e8f7ff', '#7fd4ff'], 12); if (c.last) orb(V3(op.P.x, op.P.y + 1.8, op.P.z), '#7fd4ff', 2.3); stop = Math.max(stop, .03 + h * .05); shove(.12 + h * .2); if (!calm) kickV.addScaledVector(d, 5 + h * 8); sound.play('block', { h }, panOf(p))
    } else if (c.kind === 'caught') { const q = me.P.clone().lerp(op.P, .5); q.y += 2; strikeNow(op, 'parry1', -30, null, 'p'); star(q, '#bfefff', 4, .2); ring(q, '#fff', 4); flash = Math.max(flash, .3); stop = Math.max(stop, .14); if (!calm) punch = Math.max(punch, .7); sound.play('parry', null, panOf(q)); me.hit = { ...c, part: 'head', side: -1, n: 6 }; me.hitFrom = me.P.clone().sub(me.drift); pop('COUNTER!', V3(op.P.x, op.P.y + 4.3, op.P.z), 'word', '#bfefff', 38) }
    else if (c.kind === 'wall' || c.kind === 'slam') {
      const wall = c.kind === 'wall', q = wall ? V3(X(op.ev.x) + Math.sign(op.ev.x - 6) * .9, 1.6, op.P.z) : V3(op.P.x, .15, op.P.z), k = wall ? .7 : cl(.45 + h * .5); burst(q, 40, [GOLD, '#fff'], 12); debris(q, 26, 9); ring(q, '#fff', wall ? 4.5 : 6, { flat: !wall }); star(q, '#fff', 3, .13); shove(.3 + k * .4); stop = Math.max(stop, .08); op.struck = .06; if (!calm) kickV.y -= wall ? 0 : 14; if (!wall) crater(q.x, 1.7, q.z); pop(wall ? 'WALL SPLAT' : 'SLAM!', V3(op.P.x, op.P.y + 4.8, op.P.z), 'word', '#ff4d6d', 38, 1); sound.play(wall ? 'wall' : 'impact', wall ? null : { move: 'grab', h: k, side: 'slam' }, panOf(q))
    } else if (c.kind === 'boo') { const p = c.part === 'head' ? world(op, 'head') : chest(op); burst(p, 12, [GOLD, '#ff9f1c', '#e8a90c'], 6); star(p, GOLD, 1.2, .08); if (op.lay == null && !op.fall) { if (op.ev.hp <= 0 && c.ends) { op.hit = op.fall = c; op.hitFrom = op.P.clone().sub(op.drift); strikeNow(op, 'gut', 0, null, 'b') } else op.flinch = { t: 0, v: hurtBits(c, .7) } } shove(.12); fans[other(c.to)] = Math.max(fans[other(c.to)], .7); sound.play('splat', { h: c.last ? 1 : .4 }, panOf(p)); if (!c.i) sound.play('boo'); if (c.last) { op.cheesed = true; spray(p, V3(0, 1, 0), 18, [GOLD, '#ffe98a', '#e8a90c'], 9) } }
    if (final && c.ends && op.ev.hp <= 0) slow = .3; else if (c.last && c.total >= 24 && c.kind === 'hit' && epic() > .4) slow = .5 // the heaviest blows get a breath of slow motion
    if (c.n) numbers(c, op, top); if (c.kind === 'miss' && !c.i && !me.hit) missedIt(c, me, op, top)
  }
  /** A flinch on top of whatever the body is doing: it comes at once and fades, it never swings back. */
  const hurtBits = (c, k) => { const z = c.side || 1; return (c.part === 'chest' ? [16, -8, -12, 14, -12, 14, 0, -8, 0, -8, z * -16, 30, 0] : [-16, -2, -8, 0, -14, 0, 0, 0, 0, 0, z * 34, -26, 0]).map(v => v * k) }
  /** Small numbers per hit, which stay in a fan, and one total at the end. */
  function numbers(c, op, top) {
    op.combo = c.i ? op.combo + 1 : 1; const many = c.of > 1 || c.kind === 'slam', x = many && !c.last ? ((c.i % 3) - 1) * .75 : 0; pop('−' + c.n, V3(top.x + x, top.y - (many && !c.last ? .5 : 0), top.z), 'dmg', c.kind === 'block' ? '#bfe6ff' : c.kind === 'boo' ? GOLD : '#fff', many && !c.last ? 26 : 34 + Math.min(40, c.n), many && !c.last ? .55 : 1)
    if (c.last && many && c.kind !== 'boo' && c.kind !== 'slam') pop(`${c.of} HITS · ${c.total}`, V3(top.x, top.y + 1, top.z), 'word', c.kind === 'block' ? '#bfe6ff' : GOLD, 34, 1.1); if (c.last && c.kind === 'hit' && c.total >= 18) pop(WORDS[(bi + ri + c.total) % 8], V3(top.x, top.y + 1.7, top.z), 'word', GOLD, 54, 1.2); if (c.last && c.kind === 'boo') pop(['BOO!', 'CHEESED!', 'SPLAT!'][(bi + ri) % 3], V3(top.x, top.y + 1, top.z), 'word', GOLD, 44, 1.1)
    const e = F[c.by]?.ev; if (c.last && c.kind === 'hit' && e) { if (e.flank) pop('FLANKED', V3(top.x, top.y + 2.4, top.z), 'word', '#9ff', 32); if (e.dive) pop('DIVE!', V3(top.x, top.y + 2.4, top.z), 'word', '#9ff', 32) }
  }
  function missedIt(c, me, op, top) { const res = me.ev.result; if (res === 'dodged') { pop('VANISHED!', top, '', '#bfffd5', 30); sound.play('vanish') } else if (op.ev.result === 'slipped') { pop('SLIPPED!', top, '', '#bfffd5', 30); sound.play('vanish') } else pop('miss', V3(me.P.x, me.P.y + 3.6, me.P.z), '', '#ffffffb0', 22) }
  /** After the last contact: what the beat leaves behind. */
  function wrap() {
    const r = M.rounds[ri], b = r.beats[bi]; closed = true; watched[ri] = Math.max(watched[ri] ?? -1, bi); $('count').className = ''; tale = story(b); tempers(bi); { const l = Math.max(F.a.mood.level, F.b.mood.level); if (l > 1 && !SIDES.some(s => b[s].boo)) sound.play('grumble', { h: l / 3 }) } chatter(bi)
    for (const s of SIDES) {
      const e = b[s], f = F[s], o = other(s), was = f.power, up = y => V3(f.P.x, f.P.y + y, f.P.z), col = f.color
      if (e.result === 'stuffed') pop('STUFFED', up(4.2), '', '#ff9f1c', 30); if (e.result === 'interrupted') pop('SNACK RUINED', up(4.6), '', '#ff4d6d', 28); if (e.move === 'scrap' && e.result === 'hit' && rule.data?.scrap_stamina) pop('SECOND WIND', up(4.4), 'word', '#3fd0ff', 30)
      if (e.result === 'healed') { pop('+' + (e.hp - f.hp), up(4), 'dmg', '#7cf25a', 46); burst(up(1.6), 50, ['#7cf25a', GOLD], 4, { grav: 5, life: 1.2 }); ring(up(0), '#7cf25a', 3, { flat: true }); sound.play('eat') }
      if ((e.move === 'charge' || e.move === 'rest') && !b[o].dmg) { pop('POWER +1', up(4.6), 'word', col, 36); ring(up(0), col, 4.5, { flat: true, life: .7 }); orb(up(1.6), col, 2.4, .35); burst(up(.3), 40, [col, '#fff'], 7, { grav: 6, life: 1 }); shove(.2) }
      if (e.limit) after(.3, () => { pop('LIMIT BREAK', up(5.4), 'word', '#fff2a0', 54, 1.5); ring(up(0), GOLD, 8, { flat: true, life: .9 }); orb(up(1.8), GOLD, 5, .7); burst(up(1), 90, [GOLD, '#fff'], 12, { grav: 4, life: 1.2 }); debris(up(0), 26, 8); lines = Math.max(lines, .7); shove(.4); sound.play('power'); cheer = 1.4 })
      Object.assign(f, { hp: e.hp, st: e.st, stunned: e.stunned, power: e.power ?? 0 }); if (e.limit) f.limit = true; if (was < 9 && f.power >= 9) after(.6, () => { pop("IT'S OVER 9000!", up(6), 'word', GOLD, 48, 1.6); sound.play('power') })
    }
    if (final) { const l = F[other(r.winner)], p = V3(l.P.x, l.P.y + 1.6, l.P.z); flash = .5; shake = 1; stop = .3; inv = .1; punch = 1.3; lines = 1; orb(p, GOLD, 9, .8); ring(p, GOLD, 16, { life: 1.1 }); ring(p, '#fff', 20, { flat: true, life: 1.2 }); burst(p, 150, ['#fff', GOLD, '#ff4d6d'], 30, { life: 1.6 }); debris(p, 50, 14); crater(p.x, 3.6, p.z); mice.wave(); line('K.O.'); after(1.5, () => line('')); cheer = 2; sound.music(0); sound.play('ko') }
    if (calm) { shake = flash = inv = punch = lines = 0 }
  }
  const shove = v => { shake = Math.max(shake, calm ? 0 : v) }

  /* ---------- movement and poses ---------- */
  const inout = t => { t = cl(t); return t * t * (3 - 2 * t) }, bell = (t, a, b) => t <= a || t >= b ? 0 : Math.sin((t - a) / (b - a) * Math.PI)
  const LANDS = .37, beaten = f => f.ev?.hp <= 0 // flight of a throw in beat time; a fighter who will not get up from this beat
  /** Back on the feet: lie, sit up, one knee, stand. Runs on its own clock, so it carries over from beat to beat. */
  const lying = f => f.floorT < .11 && f.floor !== 'plant' ? ['flop', .07, 'strike', 0] : [f.floor || 'down', f.floor === 'plant' ? .14 : .17, 'fall', 0]
  const getUp = f => f.lay < .32 ? lying(f) : f.lay < .54 ? [f.floor === 'plant' ? 'kneel' : 'situp', .2, 'calm'] : f.lay < .76 ? ['kneel', .18, 'calm'] : ['crouch', .14, 'calm']
  function falling(f, o, s, dt) {
    const c = phase === 'beat' && f.fall, age = c ? t - c.t : -1; if (phase === 'beat' && f.ev && !c && t > .02) f.lay = null
    if (c && f.lay == null && age > (c.launch ? LANDS : c.move === 'fondue' ? sec(.3) : c.move === 'sweep' ? sec(.16) : sec(.38))) { f.lay = 0; if (!paused) { const h = beaten(f) ? 1 : c.launch ? .65 : .3; sound.play('thud', { h }, panOf(f.P)); shove(.1 + h * .3); if (!calm) kickV.y -= 4 + h * 9; ring(V3(f.P.x, 0, f.P.z), '#fff', beaten(f) ? 5 : 2.6, { flat: true, life: .45 }); for (let i = 0; i < 16; i++) { const a = rnd(TAU); spark(V3(f.P.x + Math.cos(a) * .5, .12, f.P.z + Math.sin(a) * .5), V3(Math.cos(a) * rnd(5, 2), rnd(1.4, .3), Math.sin(a) * rnd(4, 1)), '#b9a88f', rnd(.9, .4), rnd(.8, .4), 0, 3) } } }
    if (f.lay != null && !f.stunned && !f.ev?.stunned && (f.hp > 0 && !beaten(f) || phase === 'outro' && M.rounds[ri].winner === s && t > .7)) { // the winner of a double knockout gets up again
      const was = f.lay; f.lay += dt; if (was < .32 && f.lay >= .32) sound.play('rise'); if (f.lay > .92) f.lay = null }
    f.floorT = f.lay == null ? 0 : f.floorT + dt
  }
  /** When a fighter leaves the wind-up: the crossing is always short, whatever the distance. */
  const strikeAt = f => f.H - sec(f.ev.move === 'jump_kick' ? .2 : f.ev.move === 'kick' ? .14 : cl(.05 + f.from.distanceTo(f.con) * .022, .06, .16))
  function travel(f, o, dt) { // Position on the path of this beat, plus the ground won and lost by the blows.
    const e = f.ev, m = e.move, P = f.P, c = f.fall, H = f.H; f.spin = f.flip = 0
    if (f.push) { const k = 1 - Math.exp(-dt * 22); f.drift.addScaledVector(f.push, k); f.push.multiplyScalar(1 - k) }
    if (c?.launch) {
      const grab = c.move === 'grab', up = grab ? c.t + sec(.17) : c.t, u = cl((t - up) / (c.t + LANDS - up)), from = f.held || f.hitFrom
      if (grab && t < up && o.j.h1) { const a = world(o, 'h1').lerp(world(o, 'h2'), .5); P.set(lerp(P.x, a.x, .5), Math.max(0, lerp(P.y, a.y - 1.75, .5)), lerp(P.z, a.z, .5)); f.held = P.clone(); return } // held by both hands, lifted, thrown
      P.lerpVectors(from, f.to, grab ? u : 1 - (1 - u) ** 1.7); P.y = f.to.y > .1 ? f.to.y : lerp(from.y, 0, u * u) + Math.sin(u * Math.PI) * (grab ? 1.1 : c.move === 'uppercut' ? 2.6 : beaten(f) ? 2 : 1.1); if (u < 1 && !e.splat) f.flip = c.move === 'uppercut' ? TAU * u : grab ? -TAU * u : 0; P.addScaledVector(f.drift, 1 - u); return
    }
    if (f.hit && !armed(f)) { const u = CURVE.snap(cl((t - f.hit.t) / sec(.26))); P.copy(f.hitFrom); if (f.hit === f.in.filter(q => q.kind === 'hit').at(-1)) P.lerp(f.to, u); P.y = f.to.y > .1 ? f.to.y : lerp(f.hitFrom.y, 0, cl((t - f.hit.t) / sec(.24)) ** 2); P.add(f.drift); return }
    if (melee(e) && e.result !== 'stuffed') {
      const go = strikeAt(f), u = cl((t - go) / (H - go)), late = score.both && score.first !== f.side, base = f.from.clone().lerp(f.mid, late ? inout((t - .02) / .2) : 0), k = f.out.findIndex(q => t < q.t), next = f.out[k], prev = f.out[(k < 0 ? f.out.length : k) - 1], spot = q => { const d = V3().copy(base).sub(o.P).setY(0); if (d.lengthSq() < .01) d.set(-f.face, 0, 0); return o.P.clone().setY(f.con.y).addScaledVector(d.normalize(), q.gap) }
      if (!f.out[0]?.gap) P.lerpVectors(base, f.con, u ** 1.5); else if (!prev) P.lerpVectors(base, spot(next), u ** 1.5); else if (next) P.lerpVectors(f.mark, spot(next), inout((t - prev.t) / Math.max(.01, next.t - prev.t - sec(.02)))); else P.copy(f.mark)
      if (u < 1) P.addScaledVector(V3().copy(base).sub(o.P).setY(0).normalize(), .2 * (t < go ? CURVE.snap(cl(t / sec(.16))) : 1 - u ** 1.5)) // a small step back loads the blow
      if (m === 'jump_kick') P.y += Math.sin(u * Math.PI) * 1.1; if (m === 'kick') f.spin = u < 1 ? -TAU * u * u : 0; const last = f.out.at(-1)?.t ?? H; if (t > last) { P.lerp(f.to.clone().add(f.drift), inout((t - last - sec(.16)) / .24)); if (m === 'uppercut' && e.result === 'hit') P.y += bell(t, last, last + sec(.5)) * 1.1 } return
    }
    const far = f.from.distanceTo(f.mid), w = m === 'dash' ? [.1, .07 + far * .02] : m === 'dodge' || m === 'retreat' ? [.08, .1] : m === 'sidestep' ? [.07, .13] : m === 'fly' ? [.12, .2] : m === 'nibble' ? [.05, .16] : [.04, .2]; P.lerpVectors(f.from, f.mid, CURVE.snap(cl((t - w[0]) / sec(w[1])))); if (m === 'sidestep' || m === 'nibble') P.y += bell(t, w[0], w[0] + sec(w[1])) * .22; if (t > H) P.lerp(f.to, inout((t - H) / .24)); P.add(f.drift)
  }
  /** The pose to chase right now, how hard to chase it, and the turn of the shoulders. */
  /** The pose of this moment: name, seconds to get there, how it moves, shoulder turn. */
  function goal(f, o, s) {
    const base = [f.P.y > 1.2 ? 'hover' : 'idle', .26, 'calm', 0, f.stance, 'rest' + (f.stanceN || 0)]
    if (phase === 'intro') return t < 2.7 ? ['face', .3, 'calm', 0] : ['idle', .16, 'snap', 0]
    if (phase === 'beat' && f.ev?.move === 'stunned' && !f.hit) return t < .05 ? [f.floor || 'down', .1, 'calm', 0] : t < .13 ? [f.floor === 'plant' ? 'kneel' : 'situp', .11, 'calm', 0] : t < .2 ? ['kneel', .1, 'calm', 0] : ['dizzy', .13, 'calm', 0]
    if (f.lay != null) return getUp(f)
    if (phase === 'route') return f.stunned ? [f.floor || 'down', .1, 'calm', 0] : base
    if (phase === 'outro') { const r = M.rounds[ri], w = r.winner; if (!r.ko && t < 1.5) return base; return !w ? base : w === s ? ['win', .22, 'snap', 0] : r.ko ? [f.floor || 'down', .2, 'fall', 0] : ['sad', .5, 'calm', 0] }
    if (phase !== 'beat' || !f.ev) return base
    const e = f.ev, m = e.move, tw = TWIST[m] || [0, 0], c = f.hit, H = f.H
    if (c && !armed(f)) { // on the receiving end
      const age = t - c.t, [n, turn, mod] = takes(c), id = 'h' + c.i; if (c.kind === 'boo') return age < sec(.2) ? ['gut', .08, 'snap', 0, null, 'b'] : [f.floor = 'plant', .15, 'fall', 0]
      if (c.move === 'fondue') return f.fall && age > sec(.24) ? [f.floor = 'plant', .16, 'fall', 0] : age < sec(.3) ? ['burn', .05, 'snap', c.side * 22, null, 'x' + c.i] : base
      if (f.fall?.launch) return age < sec(.04) ? [n, .001, 'snap', turn, mod, id] : age > LANDS - sec(.06) ? (f.floor = n === 'chin' ? 'sprawl' : 'down', ['flop', .1, 'strike', 0]) : [n === 'chin' ? 'launch' : 'fly', .1, 'snap', 0]
      if (f.fall) return age < sec(.13) ? [n, .001, 'snap', turn, mod, id] : n === 'trip' ? (f.floor = 'down', ['flop', .12, 'fall', 0]) : age > sec(.28) ? [f.floor = 'plant', .15, 'fall', 0] : ['kneel', .16, 'calm', 0]
      return age < sec(c.last ? .2 : .3) ? [n, .001, 'snap', turn, mod, id] : base
    }
    if (melee(e)) {
      const go = strikeAt(f); if (e.result === 'stuffed') return t < .3 ? [m + '0', .14, 'snap', tw[0]] : base
      if (t < go) return [m + '0', .13, 'snap', tw[0]]; const k = f.out.findIndex(q => t < q.t + sec(q.last ? .15 : .045)), q = f.out[k]; if (!q) return m === 'grab' && e.result === 'hit' && t < H + sec(.42) ? ['toss', .15, 'calm', 0] : base; if (m === 'grab' && t > q.t + sec(.03) && e.result === 'hit') return ['toss', .15, 'calm', 0]
      const [n, turn] = blow(q), lead = sec(m === 'kick' ? .1 : q.of > 1 && !q.last ? .038 : .05); if (t >= q.t) return [n, .001, 'exact', turn, null, 'c' + q.i]
      if (t >= q.t - lead) return [n, lead * SPAN, 'strike', turn, null, 'c' + q.i]
      if (k) return [q.last ? 'jab0' : q.limb === 'h2' ? 'jab' : 'jab2', .06, 'snap', q.last ? turn * -.9 : turn * -.4, [0, 0, -30, 40, -30, 40, 0, 0, 0, 0, 0, 0, 0], 'w' + q.i] // fists come back between punches; the last one winds up again
      return f.from.distanceTo(f.con) > 1.3 || e.dive ? m === 'kick' || m === 'jump_kick' ? [m + '0', .06, 'snap', tw[0]] : ['lunge', .05, 'snap', tw[0] * .6] : [m + '0', .1, 'snap', tw[0]]
    }
    if (m === 'fly') return t < .12 ? ['fly0', .1, 'snap', 0] : t < .4 ? ['rise', .1, 'snap', 0] : base
    if (m === 'dash') return t < .1 ? ['fly0', .08, 'snap', 0] : t < .1 + sec(.2) ? ['dash', .05, 'snap', 0] : base
    if (m === 'sidestep') return t < .07 ? ['crouch', .06, 'snap', 0] : t < .07 + sec(.2) ? ['sidestep', .07, 'snap', 0] : base
    if (m === 'dodge' || m === 'retreat') return t < .24 ? ['sidestep', .07, 'snap', 0] : t < .46 ? ['parry1', .1, 'snap', 0] : base
    if (m === 'block') { const q = f.in.filter(x => x.kind === 'block' && x.t <= t).at(-1); return q && t < q.t + sec(.26) ? ['brace', .001, 'snap', 6 + q.side * 14, null, 'g' + q.i] : t < score.last + .1 ? ['block', .1, 'snap', 10] : base }
    if (m === 'parry') { const own = f.out[0]; return own && t >= own.t - sec(.05) ? t < own.t + sec(.24) ? ['cross', .05, 'strike', -50, null, 'c0'] : base : t < score.last + .06 ? ['parry1', .1, 'snap', tw[0]] : base }
    if (m === 'cheese_throw') { if (e.result === 'stuffed') return base; const q = f.out.find(x => t < x.t - sec(.18)); return q ? ['cheese_throw0', q.i ? .06 : .14, 'snap', tw[0], null, 'w' + q.i] : t < f.out.at(-1).t + .04 ? [f.out.filter(x => t >= x.t - sec(.18)).at(-1).i % 2 ? 'cheese_throw2' : 'cheese_throw', .05, 'snap', 30, null, 'c' + f.out.filter(x => t >= x.t - sec(.18)).at(-1).i] : base }
    if (m === 'charge' || m === 'rest') return t < .1 ? ['charge0', .12, 'snap', 0] : t < score.end - .06 ? ['charge', .09, 'snap', 0] : base
    if (m === 'fondue') return e.result === 'stuffed' ? t < .3 ? ['fondue0', .18, 'snap', tw[0]] : base : t < H - sec(.05) ? ['fondue0', .2, 'snap', tw[0]] : t < (f.out.at(-1)?.t ?? H) + .1 ? ['fondue', .05, 'strike', tw[1]] : base
    if (m === 'nibble') return t < .08 ? ['crouch', .06, 'snap', 0] : t < score.end - .04 ? ['nibble', .12, 'snap', 0] : base
    return base
  }
  function zone(f, e) { // Lights up the ground that an attack is about to cover.
    const reach = { jab: 2, scrap: 2, sweep: 2, kick: 3, uppercut: 2, grab: 2, jump_kick: 5, cheese_throw: 9, fondue: 5 }[e.move], on = phase === 'beat' && reach && t < f.H + .04 && e.result !== 'stuffed'; f.zone.visible = !!on; if (!on) return
    const U0 = f.zoneU; U0.k.value = cl(t / f.H); U0.a.value = cl(t / .07) * (t > f.H ? .4 : .75); const leap = e.move === 'jump_kick'; U0.round.value = leap ? 1 : 0
    if (leap) { f.zone.position.set(f.con.x + Math.cos(f.yaw) * 1.2, .04, f.con.z); f.zone.scale.set(3, 3, 1); f.zone.rotation.y = 0; return }
    const len = reach * TILE + .6, wide = e.move === 'kick' ? LZ * 2.7 : e.move === 'fondue' ? 1.9 : 1.25, z = touch(e) || e.move === 'fondue' || e.move === 'cheese_throw' ? f.con.z : f.mid.z; U0.asp.value = len / wide; f.zone.scale.set(len, wide, 1); f.zone.rotation.y = f.face > 0 ? 0 : Math.PI; f.zone.position.set((t < .2 ? f.P.x : f.mid.x) + f.face * len / 2, .04, z)
  }
  // Between blows nobody stands still: fighters drift around their spot, change their stance and keep their distance alive.
  const STANCES = [null, [5, -7, -16, 14, 10, -12, 8, -10, 2, -6, 14, 4, 0], [-5, 2, 12, -8, -10, 8, -8, 8, 6, 6, -12, -6, 0], [2, -4, 22, -26, 4, -20, 4, -6, -4, -4, 6, 6, 0]]
  function footwork(f, dt) {
    const home = f.to || f.P; if (f.stunned || f.lay != null) return; f.wait = (f.wait || 0) - dt; if (f.wait <= 0) { const u = f.dice || Math.random; f.wait = .28 + u() * .34; f.roam = V3((u() * 2 - 1) * .42, 0, (u() * 2 - 1) * .3); if (u() < .6) { f.stance = STANCES[Math.floor(u() * 4)]; f.stanceN = (f.stanceN || 0) + 1 } }
    const up = home.y > .1; ik1.copy(home).add(f.roam); if (up) ik1.y += Math.sin(clock * 2 + (f.side === 'a' ? 0 : 2)) * .16; f.P.lerp(ik1, 1 - Math.exp(-dt * 3.4))
  }
  const near = (from, to) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }
  function fighters(dt) {
    for (const s of SIDES) {
      const f = F[s], o = F[other(s)], e = f.ev; let hide = false; f.planted = true
      if (phase === 'beat' && e) {
        travel(f, o, dt); const m = e.move, last = f.out.at(-1)?.t ?? f.H
        if (['dash', 'dodge'].includes(m) && t > .07 && t < .18 && !calm) hide = true
        if (['dash', 'jump_kick', 'dodge'].includes(m)) cue('v' + s, .05, () => { sound.play(m === 'dash' ? 'dash' : 'vanish'); ring(V3(f.P.x, f.P.y + 1.7, f.P.z), '#fff', 1.7, { life: .25 }) })
        if (melee(e)) for (const c of f.out) cue('s' + s + c.i, c.t - sec(c.of > 1 ? .09 : .16), () => sound.play('swing', { h: c.of > 1 && !c.last ? .12 : HEFT[m] || .3, d: (c.of > 1 ? .09 : .16) / speed / PACE }, panOf(f.P))); if (m === 'fly') cue('u' + s, .1, () => sound.play('dash')); if (m === 'sidestep' || m === 'nibble') cue('u' + s, .03, () => sound.play('swing'))
        if (m === 'charge' || m === 'rest') { cue('r' + s, .03, () => sound.play('power')); if (Math.random() < dt * 50) levitate(f.P.x, f.P.z) }
        if (m === 'fondue' && e.result !== 'stuffed') { cue('f' + s, 0, () => sound.play('charge', Math.min(4, f.H * SPAN / speed / PACE))); if (t < f.H && Math.random() < dt * 70) levitate(f.P.x, f.P.z); cue('b' + s, f.H - .03, () => sound.play('beam', Math.min(4, (last + .1 - f.H) * SPAN / speed / PACE))) }
        if (m === 'cheese_throw' && e.result !== 'stuffed') for (const c of f.out) cue('c' + s + c.i, c.t - sec(.26), () => sound.play('blast'))
        if (m === 'dash' && t < .28) for (let i = 0; i < 2; i++) spark(V3(f.P.x, f.P.y + .15, f.P.z + rnd(.4, -.4)), V3(-f.face * rnd(6, 2), rnd(3), rnd(1, -1)), '#cdbfae', .5, .5, 0)
        if (f.fall?.launch && f.lay == null) spark(V3(f.P.x, f.P.y + 1.4, f.P.z), V3(rnd(1, -1), rnd(1, -1), rnd(1, -1)), '#ffffff', .5, .35, 0)
        if (f.push?.lengthSq() > .004 && f.P.y < .1 && !paused) spark(V3(f.P.x, .1, f.P.z + rnd(.3, -.3)), V3(rnd(1, -1), rnd(1.2, .3), rnd(1, -1)), '#cdbfae', .5, .5, 0, 3) // heels skid
        f.planted = !(melee(e) && !f.hit && t > strikeAt(f) - .02 && t < (['kick', 'jump_kick', 'uppercut', 'sweep'].includes(m) ? last + .12 : f.H - .01)) && !(['dash', 'dodge', 'sidestep', 'fly', 'nibble', 'retreat'].includes(m) && t < .3) && !f.fall && !(m === 'stunned' && t < .2)
        const near2 = f.out.find(c => c.kind !== 'miss' && c.kind !== 'caught' && t >= c.t - sec(.015) && t < c.t + sec(c.last ? .06 : .04)); if (near2 && melee(e)) { f.now = near2; f.reach = 1; f.aim = contact(f, o, near2) } else f.reach = lerp(f.reach, 0, cl(dt * 30))
      } else { f.reach = 0; if (phase === 'route') footwork(f, dt); if (phase === 'outro') { f.P.y = lerp(f.P.y, 0, cl(dt * 7)); f.planted = M.rounds[ri].winner === s || !M.rounds[ri].ko } }
      f.g.visible = !hide; zone(f, e || {})
      const want = Math.atan2(-(o.P.z - f.P.z), o.P.x - f.P.x); if (!f.flip) f.yaw += near(f.yaw, want) * cl(dt * 12)
      falling(f, o, s, dt); if (f.lay != null) f.planted = false
      const [n, d, curve, tw, mod, id] = goal(f, o, s), br = Math.sin(clock * 2.1 + (s === 'a' ? 0 : 2)), rest = n === 'idle' || n === 'hover' || n === 'face' || n === 'dizzy', buzz = n === 'charge' || n === 'fondue0' ? Math.sin(clock * 70) * 1.6 : 0; pose(f, n, d, curve || 'calm', tw || 0, rest ? [br * .8, br * 1.3, br * -2, br * 2, br * -1.6, br * 2, 0, 0, 0, 0, 0, br * 2] : [0, buzz], dt, mod, id)
      const target = phase === 'end' ? M.winner === s || !M.winner ? 1 : 0 : phase === 'outro' ? M.rounds[ri].winner === s ? 1 : 0 : phase === 'intro' ? 0 : f.hp > 0 && (f.limit || f.power >= 7) ? 1 : 0; f.sup = lerp(f.sup, target, cl(dt * 7))
    }
    buildBoth(dt)
    for (const s of SIDES) {
      const f = F[s], e = f.ev, o = F[other(s)]
      const charging = phase === 'beat' && e && t < score.end - .05 && ['charge', 'rest', 'fondue'].includes(e.move) ? 1 : 0; dress(s, dt, f.hp <= 0 ? 0 : phase === 'intro' ? .4 : .2 + f.power * .06 + f.sup * .4 + charging * .4, charging)
      const guard = phase === 'beat' && e && (e.move === 'block' || e.move === 'parry') ? cl(bell(t, .02, score.end + .04) * 1.6) : 0; f.shield.visible = guard > .01; f.shield.position.copy(f.P); f.shield.position.y += 1.75; f.shield.rotation.y = clock * 1.5; f.shield.material.opacity = guard * (e?.move === 'parry' ? .22 : .34); f.shield.material.color.copy(hot(e?.move === 'parry' ? '#ffffff' : '#7fd4ff', 1.4)); f.shield.scale.setScalar(.86 + guard * .14); if (phase !== 'beat' || !e) continue
      if (e.move === 'stunned' && !f.hit) { const h = world(f, 'head'); for (let k = 0; k < 3; k++) wedge(V3(h.x + Math.cos(clock * 5 + k * 2.1) * .7, h.y + .6, h.z + Math.sin(clock * 5 + k * 2.1) * .7), .42, clock * 3 + k) }
      if (e.move === 'nibble' && t > .14 && t < score.end) { const h = world(f, 'h1'); h.y += .15; wedge(h, .95 * (1 - inout((t - .3) / .2)), 1); if (!paused) { const a = clock * 14; spark(V3(f.P.x + Math.cos(a) * 1.2, f.P.y + (t - .14) * 8, f.P.z + Math.sin(a) * 1.2), V3(0, 1, 0), '#7cf25a', .5, .5, 0) } }
      for (const c of f.in) if (c.kind === 'boo' && t > c.t - .3 && t < c.t) for (let k = 0; k < (c.last ? 5 : 3); k++) { // a volley out of the stands, thrown by the mice that held it up
        const q = cl((t - c.t + .3 - k * .012) / (.3 - k * .012)), m = mice.thrower(f.P.x, c.i * 5 + k); m.busy = 1; if (q <= 0) continue; const big = c.last && !k; wedge(V3(lerp(m.x, f.P.x + (k - 1) * .1, q), lerp(m.y + 1.2, f.P.y + (c.part === 'head' ? 2.7 : 1.7), q) + Math.sin(q * Math.PI) * (2.2 + m.k * 1.4), lerp(m.z, f.P.z - .3, q)), big ? 1.9 : .85, clock * (9 + k) + k) }
    }
  }
  function kiAttacks(dt) {
    hideBeams(); let storm = 0
    if (phase === 'beat') for (const s of SIDES) {
      const f = F[s], e = f.ev, o = F[other(s)], { beamU, beam, beamCore, beamOut, beamHead, ball } = BEAM[s]; if (!e) continue; const ahead = V3(Math.cos(f.yaw), 0, -Math.sin(f.yaw)), hands = world(f, 'h1').lerp(world(f, 'h2'), e.move === 'fondue' ? .5 : 0).addScaledVector(ahead, .25), aim = V3(o.P.x, o.P.y + 2, o.P.z), lands = TOUCH.includes(e.result)
      if (e.move === 'cheese_throw') { // A volley of five shots on spreading arcs that close in on the target.
        const fly = sec(.26); if (e.result !== 'stuffed' && t < f.H - fly) { ball.visible = true; ball.position.copy(hands); ball.scale.setScalar(.12 + t * 2.4 + Math.sin(clock * 50) * .03); storm = Math.max(storm, t * 1.4) }
        if (e.result !== 'stuffed') for (const c of f.out) for (let k = 0; k < (c.last ? 3 : 1); k++) { // one shot per contact, three for the last
          const q = (t - (c.t - fly)) / fly - k * .06, back = c.kind === 'caught' && q > 1; if (q <= 0 || q > (c.kind === 'caught' ? 2.2 : 1)) { if (q > 1 && c.kind === 'miss') cue('x' + s + c.i + k, c.t, () => { const g = V3(f.P.x + f.face * 15, .3, f.P.z + c.side * 1.1); burst(g, 16, [GOLD, '#ff9f1c'], 7); debris(g, 6, 6); crater(g.x, .9, g.z); sound.play('tap') }); continue }
          const start = V3(f.P.x, f.P.y + 2, f.P.z).addScaledVector(ahead, .9), end = c.kind === 'miss' ? V3(f.P.x + f.face * 15, .3, f.P.z + c.side * 1.1) : c.part === 'head' ? world(o, 'head') : chest(o), u = back ? 2 - q : q, p = start.clone().lerp(end, cl(u)), bow = Math.sin(cl(u) * Math.PI); p.z += bow * (c.side * 1.5 + (k - 1) * .7 * (c.last ? 1 : 0)); p.y += bow * .8; wedge(p, c.last ? 1.4 : 1.15, clock * 22 + k); if (!paused) for (let i = 0; i < 2; i++) spark(p, V3(rnd(1, -1), rnd(1, -1), rnd(1, -1)), i ? GOLD : '#ff9f1c', .55, .35, 0)
        }
      }
      if (e.move === 'fondue') {
        const stuffed = e.result === 'stuffed', HIT = stuffed ? .3 : f.H, over = (f.out.at(-1)?.t ?? HIT) + .1
        if (t < HIT) { const k = t / HIT; storm = Math.max(storm, ease(k * 1.4)); ball.visible = true; ball.position.copy(hands); ball.scale.setScalar(.08 + k * k * .75 + Math.sin(clock * 60) * .04); flashLight.position.copy(hands); flashLight.position.z += 2.6; flashLight.color.set(GOLD); flashLight.intensity = Math.max(flashLight.intensity, k * 26); shake = Math.max(shake, calm ? 0 : k * .13); if (!paused) for (let i = 0; i < 3; i++) { const a = rnd(TAU), d = rnd(3.4, 1.5), q = V3(hands.x + Math.cos(a) * d, hands.y + Math.sin(a) * d, hands.z + rnd(1, -1)); spark(q, hands.clone().sub(q).multiplyScalar(3.2), GOLD, .26, .3, 0, 0) } if (Math.random() < .3) bolt(hands, .8 * k) }
        else if (t < over && !stuffed) {
          const q = (t - HIT) / (over - HIT), end = clash() && q < .62 ? hands.clone().lerp(world(o, 'h1'), .5 + Math.sin(clock * 9) * .04) : lands ? aim : hands.clone().addScaledVector(V3(f.face, 0, 0), TILE * 7), d = end.clone().sub(hands), w = Math.sin(cl(q * 1.15 + .12) * Math.PI) ** .5 * .72 * (1 + Math.sin(clock * 55) * .07) * (1 + f.power * .05), len = d.length() * ease(q * 9); storm = 1 - ease((q - .7) / .3); d.normalize()
          beam.visible = beamHead.visible = true; beam.position.copy(hands); beam.quaternion.setFromUnitVectors(FWD, d); beamCore.scale.set(len, w * .5, w * .5); beamOut.scale.set(len, w * 1.15, w * 1.15); beamU.a.value = cl((1 - q) * 5); beamHead.position.copy(hands).addScaledVector(d, len); beamHead.scale.setScalar(w * 1.45)
          ball.visible = true; ball.position.copy(hands); ball.scale.setScalar(w * .8); flashLight.position.copy(beamHead.position); flashLight.position.z += 4; flashLight.color.set(GOLD); flashLight.intensity = 60; if (!calm) { shake = Math.max(shake, .38); lines = Math.max(lines, .55); punch = Math.max(punch, .3) } if (!paused) { burst(beamHead.position, 3, [GOLD, '#ff9f1c', '#fff'], 12); if (Math.random() < .5) debris(V3(beamHead.position.x, .1, beamHead.position.z), 2, 7) }
        }
      }
    }
    dark = lerp(dark, storm, cl(dt * 9)); dark = Math.max(dark, melt * .42); skyU.dark.value = dark; sun.intensity = 2.6 - dark * 1.7; hemi.intensity = 1.5 - dark * .8
  }
  function finale(dt) {
    const w = M.winner, land = 1.5; big.visible = dragon.visible = rays.visible = true; rays.material.uniforms.a.value = .5 * ease((t - land) / .8); dark = lerp(dark, .75, cl(dt * 3)); skyU.dark.value = dark; hideBeams()
    for (let i = 0; i < DN; i++) { const q = clock * .42 - i * .062, r = 11 + Math.sin(q * .7) * 2, m = segs[i]; m.position.set(Math.cos(q) * r, 8.4 + Math.sin(q * 2.1) * 2.6, -8 + Math.sin(q) * 5.5); if (i) m.lookAt(segs[i - 1].position) } { const q = clock * .42 + .062; segs[0].lookAt(Math.cos(q) * 11, 8.4 + Math.sin(q * 2.1) * 2.6, -8 + Math.sin(q) * 5.5) }
    const drop = t < land ? lerp(24, 7, (t / land) ** 2) : 7 + Math.sin(clock * 1.6) * .18; big.position.set(0, drop, 0); big.rotation.set(.15, Math.sin(clock * .7) * .7, clock * .25)
    SIDES.forEach(s => { const f = F[s], won = !w || w === s, x = w ? won ? 6 : 8.7 : s === 'a' ? 4.9 : 7.1; f.P.set(X(x), 0, 0); f.yaw = won && w ? -.35 : w ? Math.PI : s === 'a' ? 0 : Math.PI; f.planted = true; f.reach = 0; f.lay = null; f.zone.visible = f.shield.visible = false; f.g.visible = true; f.sup = lerp(f.sup, won ? 1 : 0, cl(dt * 4)); pose(f, won ? w ? 'win' : 'win2' : 'sad', .4, 'calm', 0, [0, Math.sin(clock * 3) * 1.6], dt); dress(s, dt, won ? .95 : .05, 0); if (!won && t > land) wedge(V3(X(x) - 1.3, .25, .5), .6, .4) }); buildBoth(dt)
    if (t > land && !boomed) { boomed = true; const p = V3(0, 6, 0); burst(p, 280, [GOLD, '#ff9f1c', '#fff'], 20, { life: 1.8 }); orb(p, GOLD, 10, 1); ring(p, '#fff', 14, { life: 1 }); ring(p, GOLD, 18, { flat: true, life: 1.2 }); debris(V3(), 50, 11); if (!calm) { shake = 1.1; flash = .9 } cheer = 3; sound.play('impact', { move: 'fondue', h: 1, side: 'a' }); sound.play('win'); sound.play('cheer') }
    if (t > land && !calm && !paused && Math.random() < dt * 40) spark(V3(rnd(12, -12), 11, rnd(3, -5)), V3(rnd(1, -1), -2, 0), [GOLD, '#ff9f1c', (F[w || 'a']).color][Math.random() * 3 | 0], .4, 4, -.6, .3)
    if (t > land) cheer = Math.max(cheer, .8)
    line(t < land ? '' : w ? F[w].name : 'Cheese shared', t < land ? '' : (w ? 'wins THE BIG CHEESE' : 'Half a wheel each') + ` · ${M.a.cheese} : ${M.b.cheese} · ${M.reason}`)
  }
  /* ---------- the camera director ---------- */
  // Shots with a purpose, chosen like a fight scene: show the ground, get close before the blow, cut on the hit, follow the body.
  // Rules that keep it readable: the camera never crosses the line between the fighters, a blow always lands inside the picture,
  // and cuts only happen on action. The longer and closer the match, the more shots the director is allowed to use.
  const tcam = new T3.PerspectiveCamera(), take = { list: [], i: -1, name: 'wide', side: 1, cuts: 0 }; let wantFov = 38, fov = 38, wantRoll = 0, roll = 0
  const epic = () => { if (!M?.rounds[ri] || phase === 'end') return 0; const low = Math.min(F.a.hp, F.b.hp); return cl(ri / 5 * .5 + (low < 30 ? .25 : low < 60 ? .12 : 0) + (heat() > 1 ? .3 : 0) + (final ? .3 : 0)) }
  const line3 = () => { const d = V3().copy(F.b.P).sub(F.a.P).setY(0); if (d.lengthSq() < .01) d.set(1, 0, 0); d.normalize(); const n = V3(-d.z, 0, d.x); if (n.z < 0) n.negate(); return { d, n, mid: F.a.P.clone().add(F.b.P).multiplyScalar(.5), up: Math.max(F.a.P.y, F.b.P.y) } }
  const swing = (n, d, az) => n.clone().multiplyScalar(Math.cos(az)).addScaledVector(d, Math.sin(az)), smooth = (a, b, x) => a + (b - a) * inout(x)
  /** Moves the camera straight back until every given body is inside the picture. */
  function frameUp(bodies, wide = .84, tall = .74) {
    tcam.fov = wantFov; tcam.aspect = camera.aspect; tcam.updateProjectionMatrix(); const pts = bodies.flatMap(f => f.fall || f.lay != null ? f.j.head ? ['head', 'hip', 'f1'].map(k => world(f, k)) : [f.P.clone()] : [V3(f.P.x, f.P.y + .1, f.P.z), V3(f.P.x, f.P.y + 3, f.P.z)])
    for (let i = 0; i < 6; i++) { tcam.position.copy(wantP); tcam.lookAt(wantL); tcam.updateMatrixWorld(); let m = 0; for (const p of pts) { pv.copy(p).project(tcam); m = Math.max(m, pv.z > 1 ? 1.5 : Math.max(Math.abs(pv.x) / (pv.y < -.2 ? wide * .66 : wide), pv.y > 0 ? pv.y / tall : -pv.y / .74)) } if (m <= 1.01) return; wantP.sub(wantL).multiplyScalar(Math.min(1.5, m * 1.01)).add(wantL) }
  }
  // Every shot gets its age in seconds, its own random number, and the fighter it is about.
  const SHOTS = {
    wide(q) { const { d, n, mid, up } = line3(), az = q.side * (.12 + q.r * .34) + q.age * .05 * q.side; wantFov = 36; wantL.copy(mid).setY(1.9 + up * .45); wantP.copy(mid).addScaledVector(swing(n, d, az), 9).setY(2 + q.r * 1.8 + up * .4); frameUp([F.a, F.b]); return 3 },
    duel(q) { const { d, n, mid, up } = line3(), az = q.side * (.1 + q.r * .3), e = epic(); wantFov = 40 - e * 4; wantL.copy(mid).setY(1.95 + up * .45); wantP.copy(mid).addScaledVector(swing(n, d, az - q.age * .09 * q.side), 8.4 - Math.min(1.6, q.age * (.5 + e))).setY(1.5 + q.r * 1.1 + up * .4); frameUp([F.a, F.b], .86, .76); return 2.4 },
    track(q) { const { d, n, mid, up } = line3(), f = q.f; wantFov = 42; wantL.copy(mid).lerp(f.P, .18).setY(1.75 + up * .45); wantP.copy(mid).lerp(f.P, .3).addScaledVector(swing(n, d, q.side * .16), 6.6).setY(1.35 + up * .5); frameUp([F.a, F.b]); return 6 },
    low(q) { const { d, n, mid, up } = line3(); wantFov = 52; wantRoll = q.side * .05 * (1 + epic()); wantL.copy(mid).setY(2.05 + up * .5); wantP.copy(mid).addScaledVector(swing(n, d, q.side * (.3 + q.r * .3)), 5.6 - Math.min(.8, q.age * .8)).setY(.42); frameUp([F.a, F.b], .86, .7); return 4 },
    shoulder(q) { const { n } = line3(), f = q.f, o = f === F.a ? F.b : F.a, d = V3().copy(o.P).sub(f.P).setY(0).normalize(); wantFov = 46; wantRoll = q.side * .03; wantL.copy(o.P).lerp(f.P, .12).setY(o.P.y + 1.85); wantP.copy(f.P).addScaledVector(d, -3.1 + Math.min(.5, q.age * .6)).addScaledVector(n, 2.5).setY(f.P.y + 2.75); frameUp([o], .7, .62); return 5 },
    face(q) { const { n } = line3(), f = q.f, o = f === F.a ? F.b : F.a, d = V3().copy(o.P).sub(f.P).setY(0).normalize(), h = f.j.head ? world(f, 'head') : V3(f.P.x, f.P.y + 2.4, f.P.z); wantFov = 34 - Math.min(5, q.age * 9); wantRoll = -q.side * .05; wantL.copy(h).addScaledVector(d, .35).setY(h.y - .12); wantP.copy(h).addScaledVector(d, 2.7).addScaledVector(n, 3.5).setY(h.y - .35); if (camera.aspect < 1) wantP.sub(wantL).multiplyScalar(1.5).add(wantL); return 7 },
    above(q) { const { d, n, mid } = line3(); wantFov = 40; wantL.copy(mid).setY(.7); wantP.copy(mid).addScaledVector(swing(n, d, q.side * .25 + q.age * .08), 6).setY(8.4); frameUp([F.a, F.b]); return 4 },
    flurry(q) { const { d, n, mid, up } = line3(), k = score.list.filter(c => c.t <= t && c.by === q.f.side).length; wantFov = 41 - k * .8; wantL.copy(mid).setY(1.95 + up * .45); wantP.copy(mid).addScaledVector(swing(n, d, q.side * (-.3 + k * .15)), 6.6 - k * .22).setY(1.5 + k * .08 + up * .4); frameUp([F.a, F.b], .86, .78); return 7 },
    pelted(q) { const { n } = line3(), f = q.f; wantFov = 46; wantL.copy(f.P).setY(f.P.y + 2.25); wantP.copy(f.P).addScaledVector(n, 7.2).setY(f.P.y + 1.5); wantP.x += q.side * .9; frameUp([f], .62, .5); return 7 },
    orbit(q) { const { d, n, mid, up } = line3(); wantFov = 44; wantRoll = q.side * .045 * (1 + epic()); wantL.copy(mid).setY(1.8 + up * .5); wantP.copy(mid).addScaledVector(swing(n, d, q.side * smooth(-.55, .5, q.age / .75)), 6.6).setY(1 + up * .3); frameUp([F.a, F.b], .88, .78); return 8 },
    launch(q) { const { n } = line3(), f = q.f, o = f === F.a ? F.b : F.a; wantFov = 50; wantRoll = q.side * .07; wantL.copy(f.P).lerp(o.P, .28).setY(1.4 + f.P.y * .62); wantP.copy(f.P).lerp(o.P, .4).addScaledVector(n, 7.4).setY(.55 + f.P.y * .1); frameUp([F.a, F.b], .92, .84); return 9 },
    ground(q) { const { n } = line3(), f = q.f, o = f === F.a ? F.b : F.a, d = V3().copy(f.to).sub(o.P).setY(0).normalize(); wantFov = 50; wantRoll = -q.side * .06; wantL.copy(f.P).setY(f.P.y * .8 + .95); wantP.copy(f.to).addScaledVector(d, 1.9).addScaledVector(n, 5.2).setY(.42); wantP.x = cl(wantP.x, -10.6, 10.6); frameUp([f], .8, .78); return 8 },
    beam(q) { const { n, d } = line3(), f = q.f, o = f === F.a ? F.b : F.a; wantFov = 46; wantRoll = q.side * .05; wantL.copy(f.P).lerp(o.P, .5).setY(1.9 + f.P.y * .5); wantP.copy(f.P).lerp(o.P, .32).addScaledVector(swing(n, d, -f.face * .5), 7.2).setY(1.2 + f.P.y * .3); frameUp([F.a, F.b], .9, .8); return 6 },
  }
  /** Plans the shots of one beat from its score. */
  function direct() {
    const u = dice(M.match, ri, bi, 'cam'), e = epic(), b = M.rounds[ri].beats[bi], blow = score.list.find(c => c.limb && c.kind !== 'miss'), lead = blow ? F[blow.by] : F[score.first] || F.a, big = score.list.find(c => c.launch) || score.list.find(c => c.last && c.total >= 18 && c.kind === 'hit'), beam = SIDES.find(s => b[s].move === 'fondue' && b[s].result !== 'stuffed'), multi = score.list.filter(c => c.by === blow?.by && c.limb).length > 2
    const pool = [['wide', 3 - e * 2], ['track', 2], ['low', .8 + e * 2.4], ['shoulder', .5 + e * 2], ['above', SIDES.some(s => b[s].move === 'sidestep' || b[s].move === 'sweep') || Math.abs(F.a.P.z - F.b.P.z) > 1 ? 1.6 : .1], ['face', blow && ['uppercut', 'kick', 'grab', 'jump_kick', 'scrap'].includes(blow.move) ? e * 2 : 0]].map(([n, w]) => [n, n === take.name ? w * .15 : Math.max(0, w)])
    let x = u() * pool.reduce((a, q) => a + q[1], 0), first = 'wide'; for (const [n, w] of pool) { if ((x -= w) <= 0) { first = n; break } } if (!blow) first = ['wide', 'track', 'above', 'low'][Math.floor(u() * (e > .4 ? 4 : 3))]; if (beam) first = 'face'
    const side = u() < .7 ? -take.side : take.side, tight = first === 'shoulder' || first === 'face', shotOf = (at, n, f, cut) => ({ t: at, n, f, cut, side, r: u() }), list = [shotOf(0, first, beam ? F[beam] : tight && u() < .3 && !beam ? F[other(lead.side)] : lead, tight || first === 'above')]
    if (beam) list.push(shotOf(F[beam].H - .035, 'beam', F[beam], true)); else if (blow && tight) list.push(shotOf(blow.t - .055, multi ? 'flurry' : e > .5 && u() < .5 ? 'low' : 'track', lead, true)); else if (blow && multi) list.push(shotOf(blow.t - .05, 'flurry', lead, false))
    const pelt = score.list.find(c => c.kind === 'boo'); if (pelt && !blow && !beam) list.push(shotOf(Math.max(.01, pelt.t - .32), 'pelted', F[pelt.to], false)) // see the volley coming
    if (big && !beam) list.push(shotOf(big.t + .004, big.launch ? final || e > .3 && u() < .45 ? 'launch' : e > .55 && u() < .5 ? 'ground' : u() < .5 ? 'launch' : 'orbit' : 'orbit', F[big.to], e > .25 && u() < .3 + e * .6)); if (final && big?.launch) list.push(shotOf(big.t + LANDS - .09, 'ground', F[big.to], true))
    let cuts = 0; const most = e < .25 ? 1 : e < .6 ? 2 : 3; for (const q of list) if (q.cut && ++cuts > most) q.cut = false; if (calm) list.length = 1, list[0] = { ...list[0], n: 'wide', cut: false }
    Object.assign(take, { list, i: -1, side, name: first })
  }
  function view(dt) {
    wantFov = 38; wantRoll = 0; const asp = camera.aspect, half = Math.tan(38 * Math.PI / 360), a = F.a.P, b = F.b.P, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, up = Math.max(a.y, b.y), gap = Math.hypot(a.x - b.x, a.z - b.z); let ang = Math.sin(clock * .23) * .22, dist = Math.max(9.4 + up * 1.7, (gap + (asp < 1 ? 4.8 : 7)) / (2 * half * asp)), high = 3, k = 3.2; wantL.set(mx, 2.05 + up * .42, mz)
    if (phase === 'beat' || phase === 'route') {
      if (phase === 'route') { if (take.route !== bi) { take.route = bi; const u = dice(M.match, ri, bi, 'duel'); take.duel = { n: 'duel', side: -take.side, r: u(), born: clock } } const q = take.duel; q.age = clock - q.born; k = SHOTS.duel(q); wantP.y = Math.max(.4, wantP.y); return go(dt, k) }
      let i = take.list.findLastIndex(q => t >= q.t); if (i < 0) i = 0; const q = take.list[i]; if (!q) return go(dt, k); const fresh = i !== take.i; if (fresh) { take.i = i; q.born = clock } q.age = clock - q.born; k = SHOTS[q.n](q); wantP.y = Math.max(.4, wantP.y); if (fresh && q.cut) { camP.copy(wantP); camL.copy(wantL); fov = wantFov; roll = wantRoll } return go(dt, k)
    }
    if (phase === 'intro') { k = 5; const s = t < 1.35 ? 'a' : t < 2.7 ? 'b' : null; if (s) { const f = F[s], wide = ri % 3; if (!cued['i' + s]) { cued['i' + s] = 1; camP.set(f.P.x + f.face * [5.2, 2.6, 3.6][wide], [1.2, .5, 3.4][wide], [4.6, 5.4, 4.8][wide]); camL.set(f.P.x, 2.4, 0) } wantFov = [38, 48, 34][wide]; wantRoll = f.face * [0, .07, -.05][wide]; wantP.set(f.P.x + f.face * [4, 3.4, 2.6][wide], [1.9, .7, 2.6][wide], [5.2, 4.6, 5.4][wide] * Math.max(1, 1.1 / asp)); wantL.set(f.P.x + f.face * .4, 1.7, 0); return go(dt, 1.2) } if (!cued.wide) { cued.wide = 1; camP.set(mx + 7, 7, dist * .9) } }
    else if (phase === 'outro') { const w = M.rounds[ri].winner, ko = M.rounds[ri].ko; if (w) { wantL.x = lerp(mx, F[w].P.x, ko ? .2 : .55); dist = Math.max(8.6, dist * (ko ? 1.04 : .84)); high = 1.5 - (ko ? .7 : 0); ang = F[w].face * smooth(.5, -.25, t / 3); wantFov = 40; wantRoll = F[w].face * (ko ? .04 : 0); wantP.set(wantL.x + Math.sin(ang) * dist, high, wantL.z + Math.cos(ang) * dist); if (ko) frameUp([F.a, F.b], .8, .72); return go(dt, 2.2) } }
    else if (phase === 'end') { dist = Math.max(15, 6.2 / (half * asp)); high = 2.4; ang = Math.sin(clock * .2) * .3; wantL.set(M.winner ? .8 : 0, 4.2, 0); k = 1.6 }
    else { ang = Math.sin(clock * .12) * .6; dist = 17; high = 4.5; k = 1; wantL.set(0, 2.6, 0) }
    wantP.set(wantL.x + Math.sin(ang) * dist, high, wantL.z + Math.cos(ang) * dist); go(dt, k)
  }
  function go(dt, k) {
    const q = cl(1 - Math.exp(-k * dt)); camP.lerp(wantP, q); camL.lerp(wantL, cl(1 - Math.exp(-k * 1.5 * dt))); fov = lerp(fov, wantFov, q); roll = lerp(roll, wantRoll, q); kickV.addScaledVector(kickP, -260 * dt).multiplyScalar(Math.exp(-13 * dt)); kickP.addScaledVector(kickV, dt).clampLength(0, 1.6)
    // Shake is smooth noise that fades, never random jumps: the picture trembles but stays readable.
    const T = clock * 2, sh = Math.min(1, shake) ** 1.4, nx = (Math.sin(T * 41) + Math.sin(T * 27.3 + 1.7)) / 2, ny = (Math.sin(T * 36.7 + .6) + Math.sin(T * 23.1 + 4)) / 2; camera.position.copy(camP).add(kickP); camera.position.x += nx * sh * .34; camera.position.y = Math.max(.32, camera.position.y + ny * sh * .28)
    camera.fov = fov - punch * 4.5; camera.updateProjectionMatrix(); camera.lookAt(ik1.copy(camL).addScaledVector(kickP, 1.25)); camera.rotateZ(roll + nx * sh * .02); camera.updateMatrixWorld()
  }
  const PETAL = [[GOLD, .05], ['#8fd0ff', .06], ['#ff9ec2', .5], ['#eaff9a', .3], ['#cfd6ff', .08], ['#ff8a1a', .4]]
  const worldI = () => M && phase !== 'end' ? ri % 6 : phase === 'end' ? 5 : 0
  const M4 = new T3.Matrix4(), Q4 = new T3.Quaternion(), E4 = new T3.Euler()
  function simulate(dt) { // Particles, rocks, rings and the crowd.
    for (let i = 0; i < PN; i++) { const p = pp[i]; if (p.l > 0) { p.l -= dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .05 && p.vy < 0) { p.y = .05; p.vy *= -.4 } } const a = p.l > 0 ? cl(p.l / p.m * 1.4) : 0; pPos[i * 3] = p.x || 0; pPos[i * 3 + 1] = p.l > 0 ? p.y : -99; pPos[i * 3 + 2] = p.z || 0; pCol[i * 4] = p.r || 0; pCol[i * 4 + 1] = p.g || 0; pCol[i * 4 + 2] = p.b || 0; pCol[i * 4 + 3] = a; pSize[i] = p.s || 0 }
    for (const k in pg.attributes) pg.attributes[k].needsUpdate = true
    for (let i = 0; i < RN; i++) { const r = rk[i]; if (r.l > 0) { r.l -= dt; if (!r.float) r.vy -= 18 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.a += dt * 5; if (r.y < r.s * .6 && r.vy < 0) { r.y = r.s * .6; r.vy *= -.35; r.vx *= .6; r.vz *= .6 } } M4.compose(V3(r.x || 0, r.l > 0 ? r.y : -50, r.z || 0), Q4.setFromEuler(E4.set(r.a || 0, r.a || 0, 0)), V3(1, 1, 1).multiplyScalar(r.l > 0 ? r.s * cl(r.l * 3) : .001)); rocks.setMatrixAt(i, M4) } rocks.instanceMatrix.needsUpdate = true; rocks.material.color.set(SCENES[worldI()].ground)
    for (const r of rings.list) { r.m.visible = r.l > 0; if (r.l <= 0) continue; r.l -= dt; const k = 1 - cl(r.l / r.life); r.m.scale.setScalar(.2 + r.size * ease(k)); r.m.material.color.copy(r.c).multiplyScalar((1 - k) ** 1.5); if (!r.flat) r.m.quaternion.copy(camera.quaternion) }
    for (const r of orbs.list) { r.m.visible = r.l > 0; if (r.l <= 0) continue; r.l -= dt; const k = 1 - cl(r.l / r.life); r.m.scale.setScalar(.2 + r.size * ease(k)); r.m.material.uniforms.a.value = (1 - k) ** 1.4 }
    for (const r of stars.list) { r.m.visible = r.l > 0; if (r.l <= 0) continue; r.l -= dt; const k = 1 - cl(r.l / r.life); r.m.scale.setScalar(r.size * (.55 + .45 * ease(cl(k * 3)))); r.m.material.uniforms.a.value = (1 - k) ** .7; r.m.quaternion.copy(camera.quaternion) }
    for (const q of SIDES) { temper[q] = lerp(temper[q], phase === 'beat' || phase === 'route' ? (F[q].mood?.level || 0) / 3 : 0, cl(dt * 6)); fans[q] *= Math.exp(-1.5 * dt) }
    const over = phase === 'outro' || phase === 'end', won = phase === 'end' ? M.winner : over ? M.rounds[ri].winner : null; if (over && won) fans[won] = Math.max(fans[won], .9)
    mice.update(dt, clock, { cheer: cl(cheer, 0, 1.4), fans, mad: temper, at: { a: F.a.P.x, b: F.b.P.x }, focus: (F.a.P.x + F.b.P.x) / 2, hot: heat() > 1, sad: over && won ? other(won) : null })
    if (worldI() === 5 && !calm && Math.random() < dt * 24) spark(V3(rnd(3, -3), 30, -76), V3(rnd(5, -5), rnd(15, 7), 0), '#ff8a1a', 2.6, 2.4, -9, .2)
    const w = worldI(); alive[w]?.forEach(fn => fn(clock)); edge.color.copy(hot(melt > .3 ? '#ff5a1a' : [GOLD, '#3fd0ff', '#ff5a4d', '#7dffa6', '#b9a4ff', '#ff8a1a'][w], 1.25 + melt * (1.2 + Math.sin(clock * 6) * .5)))
    if (!calm) { // One kind of weather per arena: dust, drizzle of light, petals, fireflies, moon dust, embers.
      if (w === 0 && Math.random() < dt * 7) spark(V3(rnd(12, -12), rnd(6, 1), rnd(2, -8)), V3(rnd(.4, -.4), rnd(.3, -.1), 0), '#ffce8a', .1, 4, 0, .2)
      if (w === 2 && Math.random() < dt * 11) spark(V3(rnd(20, -16), 9, rnd(4, -13)), V3(-rnd(1.8, .8), -rnd(1.5, .8), rnd(.5, -.5)), '#ff9ec2', .2, 7, 0, 0)
      if (w === 3 && Math.random() < dt * 6) spark(V3(rnd(16, -16), rnd(5, .6), rnd(1, -13)), V3(rnd(.7, -.7), rnd(.6, -.3), 0), '#eaff9a', .26, 3.6, 0, .1)
      if (w === 4 && Math.random() < dt * .35) spark(V3(rnd(40, 0), 34, -85), V3(-34, -11, 0), '#ffffff', 2, 1.5, 0, 0)
    }
    melt = lerp(melt, heat() > 1 ? 1 : 0, cl(dt * 1.1)); floodU.a.value = melt; flood.visible = melt > .02; if (melt > .4 && !calm && Math.random() < dt * 26) { const side = Math.random() < .5 ? -1 : 1; spark(V3(side * rnd(13, RX + .3), .1, rnd(4, -5)), V3(0, rnd(4.5, 2), 0), '#ffb02e', .34, 1.3, -3, .3) }
    if (worldI() === 5 && !calm && Math.random() < dt * 14) spark(V3(rnd(14, -14), 0, rnd(4, -7)), V3(rnd(.6, -.6), rnd(2, .8), 0), '#ff7a1a', .16, 3, 0, 0)
  }

  function hud() {
    $('nx').classList.toggle('go', held); const fighting = phase === 'beat' || phase === 'route', show = phase === 'intro' || fighting || phase === 'outro', r = M?.rounds[ri]; $('hud').hidden = !show; $('msg').classList.toggle('low', phase === 'end' || phase === 'outro'); $('msg').classList.toggle('top', phase === 'intro' && t < 2.7); $('ca').hidden = $('cb').hidden = !fighting && !(phase === 'outro' && stage.clientWidth > 700); put('cap', fighting ? tale.map(x => `<p>${x}</p>`).join('') : '')
    $('track').hidden = !show; if (show) {
      track(); logs()
      const prior = ri ? M.rounds[ri - 1].cheese : { a: 0, b: 0 }, c = phase === 'outro' ? r.cheese : prior
      for (const s of SIDES) { const f = F[s]; $('hp' + s).style.width = f.hp + '%'; $('hq' + s).style.width = f.hp + '%'; $('v' + s).textContent = f.hp; $('ki' + s).style.setProperty('--n', f.st * 10 + '%'); const pw = $('pw' + s); { let h = f.rich ? `<span data-t="f:my_stamina">${icon('stamina')}${f.st}</span><span data-t="f:my_power">${icon('power')}${f.power + 1}k</span>` : ''; const hot2 = fighting && heat() > 1 ? `<span class="mt" data-t="${bi > 15 ? 'overtime' : 'meltdown'}">${icon('meltdown')}×${heat()}</span>` : ''; h += hot2; const md = fighting && f.mood; if (md?.level) h += `<span class="md l${md.level}" data-t="crowd" data-x="${s}" aria-label="crowd: ${md.n} passive beats">${icon(['', 'bored', 'cross', 'mad'][md.level])}${md.limit ? Array.from({ length: md.limit }, (_, i) => `<i class="${i < md.n ? 'on' : ''}"></i>`).join('') : ''}</span>`; if (pw.dataset.h !== h) { pw.dataset.h = h; pw.innerHTML = h } } pw.classList.toggle('max', f.limit || f.power >= 7); const w = $('w' + s), n = String(c[s]); if (w.dataset.n !== n) { w.dataset.n = n; w.textContent = n < 1 ? '' : n <= 6 ? '🧀'.repeat(n) : `🧀×${n}`; w.setAttribute('aria-label', `${n} wedges`) }
        const l = $('m' + s), name = phase === 'beat' && f.ev ? NAMES[f.ev.move] ?? '' : ''; if (l.textContent !== name) l.textContent = name; if (name) place(l, V3(f.P.x, f.P.y - .35, f.P.z + .5), -50); const b = bubbles.find(q => q.s === s), u = $('u' + s), on = phase === 'intro' && b && (s === 'a' ? t < 1.35 : t >= 1.35 && t < 2.7); u.hidden = !on; if (on) { if (u.textContent !== b.text) u.textContent = b.text; place(u, V3(f.P.x + f.face * 1.6, 3.5, 0), -50) } }
      const la = $('ma'), lb = $('mb'); if (la.textContent && lb.textContent) { const p = la.getBoundingClientRect(), q = lb.getBoundingClientRect(), left = p.left <= q.left, over = (left ? p.right - q.left : q.right - p.left) + 10; if (over > 0 && Math.abs(p.top - q.top) < p.height) { la.style.transform = `translateX(${(left ? -over : over) / 2}px) ` + la.style.transform; lb.style.transform = `translateX(${(left ? over : -over) / 2}px) ` + lb.style.transform } }
      $('rn').textContent = 'ROUND ' + r.round; stage.classList.toggle('hot', heat() > 1); stage.classList.toggle('film', final && phase === 'beat' && t > score.last - .01); $('bt').textContent = fighting ? bi > 15 ? `overtime ${bi - 15} / 4` : `beat ${bi + 1} / 16` : SCENES[ri % 6].name; $('bt').dataset.t = fighting ? bi > 15 ? 'overtime' : heat() > 1 ? 'meltdown' : 'beat' : 'round'; $('pr').textContent = `${r.prize} wedge${r.prize > 1 ? 's' : ''} at stake`
      if (phase === 'intro') { const s = t < 1.35 ? 'a' : 'b'; line(t < 2.7 ? F[s].name : 'FIGHT!'); put('deal', t < 2.7 ? r.decks[s].map((c, i) => [c, i]).filter(([c]) => c.round === r.round).map(([c, i]) => card(c, i, 'dealt')).join('') || '<p>passes: no new cards</p>' : ''); $('deal').dataset.s = s } else if (phase === 'outro') { const n = r.prize + r.bonus; if (!r.ko && t < 1.5) line('TIME!', `${r.hp[0]} HP against ${r.hp[1]} HP`); else line(r.winner ? `${F[r.winner].name} takes the round` : 'Draw', r.winner ? `${r.ko ? '' : `${Math.max(...r.hp)} to ${Math.min(...r.hp)} HP · `}+${n} cheese wedge${n > 1 ? 's' : ''}${r.bonus ? ' (K.O. bonus)' : ''}` : ri === 5 ? 'Nobody gets the wedges' : 'Wedges carry over') }
    } else if (phase === 'missing') line('No such fight', 'This match does not exist.'); else if (!M) { if (renderer) line('Loading', 'Warming up the fondue') }
    else if (phase === 'wait') M.b ? line(`Round ${M.round}: decks are cooking`, SIDES.map(s => `${M[s].name}: ${M[s].ready ? 'locked in' : 'choosing cards'}`).join(' · ')) : line('Waiting for a rival', `${M.a.name} is warming up`)
    for (const q of squeaks) { const age = q.life - q.l, p = spot(q.seat), W = stage.clientWidth, H = stage.clientHeight, w = q.el.offsetWidth / 2 + 6, x = (p.x * .5 + .5) * W, y = (-p.y * .5 + .5) * H, nx = p.x, ny = p.y, hides = SIDES.some(s => { const o = outline(F[s]), e = w / W * 2; return nx + e > o.l && nx - e < o.r && ny < o.t && ny + .3 > -.9 }), off = p.z > 1 || x < -20 || x > W + 20 || p.y > .8 || p.y < -.6 || hides; if (q.top) { q.el.style.opacity = stage.classList.contains('film') ? 0 : cl(Math.min(age / .05, q.l / .12)); q.el.style.setProperty('--tail', '0px'); q.el.style.transform = `translate(${W / 2}px,${($('hud').offsetHeight || 0) + 4}px) translate(-50%,0)`; continue } if (off && clock > (q.next || 0)) { q.next = clock + .12; const was = q.seat; squeaks = squeaks.filter(z => z !== q); const s = seatFor(q.side, q.u); squeaks.push(q); if (s) q.seat = s; else q.seat = was } q.el.style.opacity = off || stage.classList.contains('film') ? 0 : cl(Math.min(age / .05, q.l / .12)); const cx = cl(x, w, Math.max(w, W - w)); q.el.style.setProperty('--tail', cl(x - cx, 14 - w, w - 14) + 'px'); q.el.style.transform = `translate(${cx}px,${Math.max(y, q.el.offsetHeight + ($('hud').offsetHeight || 0) + 6)}px) translate(-50%,-100%) scale(${.6 + .4 * cl(age / .07)})` }
    if (phase !== 'intro') put('deal', ''); if (!show) for (const s of SIDES) { $('u' + s).hidden = true; $('m' + s).textContent = '' }
    const z = cl(stage.clientWidth / 1100, .46, 1.1), W = stage.clientWidth, H = stage.clientHeight, roof = ($('hud').hidden ? 10 : $('hud').offsetHeight + 4) + (squeaks.some(q => q.top) ? squeaks.find(q => q.top).el.offsetHeight + 10 : 0), taken = []; for (const p of pops) {
      const k = p.l / p.life, grow = 1 + cl(k - .84) * 5; p.el.style.fontSize = p.size * z + 'px'; p.el.style.opacity = cl(k * 3); const w = p.el.offsetWidth * grow, h = p.el.offsetHeight * grow; pv.copy(p.p).project(camera)
      const x = cl((pv.x * .5 + .5) * W, w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4)); let y = cl((-pv.y * .5 + .5) * H, roof + h / 2, H - 26)
      for (const q of [...taken, ...taken, ...taken]) if (Math.abs(x - q.x) < (w + q.w) / 2 && Math.abs(y - q.y) < (h + q.h) / 2) y = q.y + (h + q.h) / 2 + 2
      taken.push({ x, y, w, h }); p.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${p.rot}deg) scale(${grow})`
    }
  }
  const pv = V3(); function place(el, p, off) { pv.copy(p).project(camera); const w = stage.clientWidth, h = stage.clientHeight, half = el.offsetWidth / 2 + 4; el.style.transform = `translate(${cl((pv.x * .5 + .5) * w, half, Math.max(half, w - half))}px,${cl((-pv.y * .5 + .5) * h, h * .2, h - 34 - ($('cap').offsetHeight || 0))}px) translate(${off}%,-50%)` }
  function step(dt) {
    clock += dt; clockU.value = clock; const real = dt; if (stop > 0) { stop -= dt; dt *= .06 }
    if (phase === 'intro' || phase === 'route' || phase === 'beat' || phase === 'outro' || phase === 'end') t += dt * (phase === 'beat' ? slow / dur : 1); const stay = phase === 'outro' && !M.rounds[ri].ko ? 5 : 3.6, end = phase === 'beat' ? score.end : phase === 'outro' ? stay + .01 : 0; held = turns && !skip && end > 0 && t >= end; if (held) t = end - .001 // Turn by turn: hold the last pose until the viewer asks for more.
    if (phase === 'beat' && slow < 1) slow = Math.min(1, slow + dt * .9)
    if (phase === 'intro') { cue('deal1', .05, () => sound.play('deal')); cue('deal2', 1.35, () => sound.play('deal')); cue('talk', .5, () => chatter(-1)); cue('fight', 2.7, () => { mice.wave(); sound.play('fight'); punch = calm ? 0 : .8 }); if (t > 3.4) { line(''); next() } }
    else if (phase === 'route') { if (travelSpark()) fight() }
    else if (phase === 'beat') {
      if (played < score.list.length && t >= score.list[played].t) { while (played < score.list.length && t >= score.list[played].t) { const c = score.list[played++]; strike(c) } fighters(0) } // both bodies take their contact pose before either limb aims
      if (!closed && played === score.list.length && t >= score.last) wrap()
      if (nets && t > score.end - .14 && !cued.near && M.rounds[ri].beats[bi + 1]) { cued.near = 1; for (const s of SIDES) if (!M.rounds[ri].beats[bi][s].stunned) { const c = could(s, bi + 1); say(s, 'Next: ' + c.text); nets[s].forEach(n => n.paint({ start: c.start && 'near', near: c.near, now: c.from })) } }
      if (t >= score.end) next()
    }
    else if (phase === 'outro' && t > stay) { if (ri + 1 < M.rounds.length) begin(ri + 1); else if (M.status === 'done') ending(); else { phase = 'wait'; ri++; mark(); sound.music(0) } }
    timers.forEach(q => q.l -= dt); const due = timers.filter(q => q.l <= 0); timers = timers.filter(q => q.l > 0); due.forEach(q => q.fn())
    wn = 0; boltN = 0; wedges.forEach(w => w.visible = false)
    if (phase === 'end') finale(dt); else { fighters(dt); kiAttacks(dt) }
    const a = bolts.geometry.attributes.position; bolts.geometry.setDrawRange(0, boltN); a.needsUpdate = true; bolts.visible = boltN > 0
    simulate(dt); view(real)
    for (const q of squeaks) q.l -= dt; squeaks = squeaks.filter(q => q.l > 0 || q.el.remove())
    for (const p of pops) { p.p.y += p.rise * dt; p.l -= dt } pops = pops.filter(p => p.l > 0 || p.el.remove())
    shake *= Math.exp(-6.5 * real); flash *= Math.exp(-9 * real); inv -= real; punch *= Math.exp(-5 * real); lines *= Math.exp(-4.5 * real); cheer *= Math.exp(-1.6 * real); flashLight.intensity *= Math.exp(-9 * real)
    sound.crowd(paused ? 0 : .25 + cheer * .7); sound.aura(paused || phase === 'wait' ? 0 : cl((F.a.glow + F.b.glow) / 2.2))
  }
  function draw() {
    if (!renderer) return; const p = pv.copy(camL).project(camera); FX.c.value.set(cl(p.x * .5 + .5), cl(p.y * .5 + .5)); FX.blur.value = calm ? 0 : cl(punch * .13, 0, .2); FX.ca.value = calm ? 0 : cl(punch * .014 + shake * .006, 0, .02); FX.inv.value = inv > 0 && !calm ? 1 : 0; FX.flash.value = flash * .4; FX.lines.value = cl(lines); composer.render()
  }
  function frame(now) {
    const ms = now - last; last = now; let dt = Math.min(.05, ms / 1000 || 0) * speed * PACE; if (!paused) for (; dt > 0; dt -= 1 / 40) step(Math.min(dt, 1 / 40)); hud(); draw() // Short steps keep the springs stable at 2x.
    // Slow machine: render fewer pixels first, then drop the glow.
    if (!document.hidden && ms < 400) { slowFrames = ms > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 1); if (slowFrames > 40) { slowFrames = 0; if (quality > .75) { quality = Math.max(.75, quality * .75); resize() } else if (bloom?.enabled) bloom.enabled = false } }
    requestAnimationFrame(frame)
  }

  /* ---------- controls ---------- */
  const keep = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v) } catch { return null } }
  // Text, cards and bars run on the browser's clock. A pause stops exactly those that are running, and play lets the same ones go on.
  let frozen = []; const freeze = v => {
    if (v) { const now = stage.getAnimations({ subtree: true }).filter(x => x.playState === 'running' && x.effect.target.id !== 'blink'); now.forEach(x => x.pause()); frozen.push(...now) } else { frozen.forEach(x => x.playState === 'paused' && x.play()); frozen = [] }
  }
  const pause = v => { freeze(v); paused = v; $('player').classList.toggle('paused', v); $('pp').setAttribute('aria-label', v ? 'Play' : 'Pause'); $('pp').innerHTML = icon(v ? 'play' : 'pause'); $('pp').dataset.x = v ? 'Play' : 'Pause'; if (v) { sound.aura(0); sound.crowd(0); sound.music(0) } else if (phase !== 'wait' && phase !== 'end') { sound.music(ri + 1); countHeat() } }
  const countHeat = () => { const h = heat(); if (h > 1) sound.heat(bi > 15 ? 5 : bi - 11) }
  const setSpeed = v => { speed = v; keep('pace', v); $('spd').querySelectorAll('button').forEach(b => { const on = +b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }) }
  const setTurns = v => { turns = v; skip = false; keep('turns', v ? 1 : 0); $('tbt').classList.toggle('on', v); $('tbt').setAttribute('aria-pressed', v) }
  const nextTurn = () => { if (paused) pause(false); skip = true } // Asked early: this turn finishes and the next one follows.
  /** Goes to a beat and lets it play from the spark on. Works backwards, forwards and across rounds. */
  function goTo(r, b) {
    if (!M?.rounds[r]) return r >= M?.rounds.length && M.status === 'done' ? ending() : null; const n = M.rounds[r].beats.length; if (b < 0) return r ? goTo(r - 1, M.rounds[r - 1].beats.length - 1) : begin(0); if (b >= n) return r + 1 < M.rounds.length ? begin(r + 1) : goTo(r, n - 1)
    const p = paused; __arena.route(r, b, .02); if (p) seek(r, b, -1)
  }
  const back = () => { if (phase === 'end') return goTo(M.rounds.length - 1, 99); goTo(ri, phase === 'outro' ? M.rounds[ri].beats.length - 1 : phase === 'intro' ? -1 : t > .75 && phase === 'beat' ? bi : bi - 1) }
  const ahead = () => { if (turns && !paused && phase !== 'end' && phase !== 'intro') return nextTurn(); if (phase === 'end') return; goTo(ri, phase === 'intro' ? 0 : phase === 'outro' ? 99 : bi + 1) }
  const flashIcon = v => { const el = $('blink'); el.innerHTML = icon(v ? 'pause' : 'play'); el.className = ''; void el.offsetWidth; el.className = 'go' }
  const toggle = () => { if (held) return nextTurn(); pause(!paused); flashIcon(paused) }
  $('pp').onclick = toggle; $('pv').onclick = back; $('nx').onclick = ahead; $('cv').onclick = toggle
  $('spd').onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(phone.matches && b.classList.contains('on') ? SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] : +b.dataset.v) }; $('tbt').onclick = () => setTurns(!turns)
  setSpeed(SPEEDS.includes(+keep('pace')) ? +keep('pace') : 1); setTurns(keep('turns') === '1')
  const unfold = v => { $('log').classList.toggle('open', v); $('logb').setAttribute('aria-expanded', v); keep('log', v ? 1 : 0) }; unfold(keep('log') === '1')
  $('log').onclick = e => { const b = e.target.closest('button[data-b],rect[data-b]'); if (b) goTo(ri, +b.dataset.b); else if (e.target.closest('#logb')) unfold(!$('log').classList.contains('open')) }

  /* ---------- phones: the fight in the middle, each board on its fighter's side ---------- */
  const phone = matchMedia('(max-width:800px),(max-height:500px) and (pointer:coarse)'), views = $('views'); let view3 = 0, drag = null, swiped = 0 // 1 is the left board, 0 the fight, -1 the right board
  function slide(p, ms = 0) { stage.style.setProperty('--p', p); stage.style.setProperty('--ms', ms + 'ms'); stage.classList.toggle('wing', Math.abs(p) > .5) }
  function look(v, ms = 260) { view3 = v; slide(v, ms); views.querySelectorAll('button').forEach(b => { const on = +b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }); for (const [s, q] of [['a', 1], ['b', -1]]) $('d' + s).inert = phone.matches && v !== q }
  function fit() { // the same two boards live under the fight on a big screen and beside it on a phone
    const on = phone.matches; document.body.classList.toggle('phone', on); for (const s of SIDES) (on ? stage : document.querySelector('.decks')).append($('d' + s)); look(0, 0); resize()
  }
  phone.addEventListener('change', fit); views.onclick = e => { const b = e.target.closest('button'); if (b) look(+b.dataset.v) }
  stage.addEventListener('pointerdown', e => { if (phone.matches && e.isPrimary) drag = { x: e.clientX, y: e.clientY, t: performance.now(), on: false } })
  stage.addEventListener('pointermove', e => {
    if (!drag || !e.isPrimary) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return drag = null; if (Math.abs(dx) < 10) return; drag.on = true; stage.setPointerCapture(e.pointerId); hints.close() }
    const p = view3 + dx / stage.clientWidth; slide(Math.abs(p) > 1 ? Math.sign(p) * (1 + (Math.abs(p) - 1) * .12) : p) // the board follows the finger and resists at the end
  })
  const drop = e => { if (!drag?.on) return drag = null; const dx = e.clientX - drag.x, fast = Math.abs(dx) / (performance.now() - drag.t) > .45, go = Math.abs(dx) > stage.clientWidth * .28 || fast ? Math.sign(dx) : 0; swiped = performance.now(); drag = null; keep('swiped', 1); look(cl(view3 + go, -1, 1), 220); if (go) navigator.vibrate?.(8) }
  stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', () => { if (drag?.on) look(view3, 200); drag = null }); stage.addEventListener('click', e => { if (performance.now() - swiped < 350) { e.stopPropagation(); e.preventDefault() } }, true)
  fit(); if (phone.matches && !calm && !keep('swiped')) setTimeout(() => { if (view3 || drag) return; slide(.16, 380); setTimeout(() => !view3 && !drag && slide(-.16, 520), 620); setTimeout(() => !view3 && !drag && slide(0, 380), 1300) }, 4200) // shows once that there is something on both sides
  $('track').onclick = e => { const b = e.target.closest('button'); if (b && M.rounds[ri].beats[+b.dataset.b]) goTo(ri, +b.dataset.b) }
  $('jump').onclick = e => { const b = e.target.closest('button'); if (!b) return; line(''); b.dataset.i === 'end' ? ending() : begin(+b.dataset.i); pause(false) }
  const label = () => { const live = sound.on && sound.running; $('snd').innerHTML = icon(live ? 'sound' : 'mute'); $('snd').setAttribute('aria-label', live ? 'Mute' : 'Turn sound on'); $('snd').classList.toggle('on', live); $('tap').hidden = !sound.on || live; $('mus').classList.toggle('on', sound.songs); $('mus').setAttribute('aria-pressed', sound.songs); $('vol').value = sound.volume }
  const mute = async () => { await sound.set(!sound.running); label() }
  $('snd').onclick = e => { e.stopPropagation(); mute() }; $('mus').onclick = () => { sound.setMusic(!sound.songs); label() }; $('vol').oninput = e => sound.setVolume(+e.target.value)
  const wake = async e => { if (e.target?.id === 'snd') return; if (sound.on && !sound.running) { await sound.unlock(); label() } }; addEventListener('pointerdown', wake); addEventListener('keydown', wake); label(); sound.unlock().then(label); setTimeout(label, 600)
  const full = () => document.fullscreenElement ? document.exitFullscreen() : $('player').requestFullscreen?.(); $('full').onclick = full
  // The bar fades away in full screen while nobody moves the mouse.
  let idle = 0; const awake = () => { $('player').classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => !paused && $('player').classList.add('idle'), 2600) }; $('player').addEventListener('pointermove', awake); awake()
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea')) return; const k = e.code, n = +(/^Digit([1-6])$/.exec(k)?.[1] || 0)
    if (k === 'Space' && e.target.closest?.('button,a')) return
    const act = { Space: toggle, ArrowRight: ahead, ArrowLeft: back, KeyT: () => setTurns(!turns), KeyM: mute, KeyF: full, ArrowUp: () => setSpeed(Math.min(SPEEDS.at(-1), speed * 2)), ArrowDown: () => setSpeed(Math.max(SPEEDS[0], speed / 2)) }[k] || (n && M?.rounds[n - 1] ? () => { line(''); begin(n - 1); pause(false) } : null)
    if (act && M) { e.preventDefault(); awake(); act() }
  })
  function seek(r, b, to) { // Show one beat of one round. Also used to check single frames.
    if (r === 'end') { ending(); while (t < to) step(1 / 60); hud(); return draw() }
    sound.hush = true; begin(r); clear(); line(''); const beats = M.rounds[r].beats
    if (b) { bi = b - 1; for (const s of SIDES) F[s].hp = beats[b - 2]?.[s].hp ?? 100; tale = story(beats[b - 1]) } // a jump also shows what just happened
    if (b) for (const s of SIDES) { const f = F[s], q = beats[b - 1][s]; reset(s, q.x); Object.assign(f, { hp: q.hp, st: q.st, power: q.power ?? 0, z: q.z || 0, fly: !!q.air, stunned: q.stunned, limit: beats.slice(0, b).some(k => k[s].limit) }); f.P.set(X(q.x), q.air ? FLY : 0, (q.z || 0) * LZ); f.q = posed(q.stunned ? 'down' : q.air ? 'hover' : 'idle'); f.key = null; if (q.stunned) f.lay = 0 }
    bi = b - 1; next(); if (phase === 'route') { t = 99; travelSpark(); fight() } view(1); let n = 0; if (to < 0) to = score.last + .02; while (t < to && bi === b && n++ < 600) step(1 / 60); sound.hush = false; hud(); draw()
  }
  window.__arena = { sunk, hud, stands(side) { F.a.g.visible = F.b.g.visible = false; camera.fov = 34; if (side) { camera.position.set(-4, 3.4, 3); camera.lookAt(16, 1.2, -4) } else { camera.position.set(2, 3.2, 1.5); camera.lookAt(1, 1.7, -9) } camera.updateProjectionMatrix(); camera.updateMatrixWorld(); const k = [lines, flash, inv, punch]; lines = flash = inv = punch = 0; draw(); [lines, flash, inv, punch] = k; F.a.g.visible = F.b.g.visible = true }, near(s, az = 0) { const f = F[s], { n, d } = line3(), c = f.rig.localToWorld(f.j.mid.clone()); camera.position.copy(c).addScaledVector(swing(n, d, az), 4.4); camera.position.y = c.y + .5; camera.fov = 38; camera.lookAt(c.x, c.y + .15, c.z); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); const k = [lines, flash, inv, punch]; lines = flash = inv = punch = 0; draw(); [lines, flash, inv, punch] = k }, side() { const { n, mid } = line3(); camera.position.copy(mid).addScaledVector(n, 6.5).setY(2); camera.fov = 38; camera.lookAt(mid.x, 1.7 + Math.max(F.a.P.y, F.b.P.y) * .5, mid.z); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); const l = lines, f = flash, i = inv, u = punch; lines = flash = inv = punch = 0; draw(); lines = l; flash = f; inv = i; punch = u }, route: (r, b, sec) => { seek(r, b, .01); bi = b - 1; next(); while (phase === 'route' && t < sec) step(1 / 60); hud(); draw() }, seek, pause, step, draw, joints: s => { const o = {}; for (const k in F[s].j) o[k] = world(F[s], k).toArray(); return o }, visible: s => { const h = world(F[s], 'head').project(camera); return h.z < 1 && Math.abs(h.x) < .96 && Math.abs(h.y) < .92 }, state: () => ({ score: score.list, played, end: score.end, hp: SIDES.map(s => F[s].hp), shot: phase === 'beat' ? take.list[take.i]?.n : '', cut: take.list[take.i]?.cut, poses: SIDES.map(s => F[s].key?.n), root: SIDES.map(s => F[s].P.toArray()), camera: camera.position.toArray(), held, speed, turns, phase, ri, bi, t, quality, bloom: bloom?.enabled, beats: M?.rounds[ri]?.beats.length }), info: () => renderer?.info.render }
  setScene(0); resize(); poll(); requestAnimationFrame(frame)
}
