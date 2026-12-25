// The 3D fight. The engine on the server decides everything; this file only replays its beats.
const V = new URL(import.meta.url).search
const T3 = await import('./vendor/three.js' + V), { createSound } = await import('./sound.js' + V), { makeBoard, exits, ARROW } = await import('./board.js' + V), { NAMES, KIND, title, icon, dress: dressIcons, makeRules, tips } = await import('./rules.js' + V)
const $ = s => document.getElementById(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = t => t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) ** 3, rnd = (a = 1, b = 0) => b + Math.random() * (a - b)
const V3 = (x = 0, y = 0, z = 0) => new T3.Vector3(x, y, z), hot = (c, k) => new T3.Color(c).multiplyScalar(k)
const TILE = 1.6, X = t => (t - 6) * TILE, U = .0188, HIT = .42, SIDES = ['a', 'b'], other = s => s === 'a' ? 'b' : 'a'
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const HEFT = { jab: .2, instinct: .25, scrap: .4, sweep: .35, kick: .55, jump_kick: .65, uppercut: .9, grab: .7 } // how heavy a swing sounds, whatever comes of it
const GOLD = '#ffd23f', MELEE = ['instinct', 'scrap', 'jab', 'kick', 'jump_kick', 'uppercut', 'sweep', 'grab'], TOUCH = ['hit', 'blocked', 'parried']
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
  idle: [10, -8, 48, 78, 12, 105, 34, -34, -30, -20], hover: [16, 8, 38, 62, -38, 58, 18, -46, -22, -40], face: [4, -4, 30, 96, 44, 84, 26, -14, -26, -10],
  hurt: [-30, 2, 20, 40, -50, 50, 40, -30, -8, -46], gut: [38, -14, 30, 30, -10, 40, 20, -50, -30, -40], fly: [-58, 40, -60, -20, -95, -10, 50, -40, 5, -60], down: [-87, -64, 96, -14, -118, -16, 84, 8, 68, 34], situp: [-34, -60, 70, 10, -62, 14, 70, -62, 52, -84], kneel: [30, -44, 52, 26, 16, 40, 80, -98, -8, -88], crouch: [34, -34, 30, 60, -10, 80, 62, -84, -14, -62], burn: [26, -16, 120, 40, 96, 60, 44, -50, -40, -20],
  jab: [22, -6, 92, 0, 20, 118, 46, -36, -42, -6], jab2: [24, -6, 22, 118, 90, 0, 46, -36, -42, -6], jab0: [-8, -10, 6, 130, -20, 120, 30, -34, -28, -22],
  kick: [-28, 6, 30, 60, -60, 40, 100, 0, -4, -8], kick0: [10, -14, 60, 80, -30, 90, 20, -70, -20, -30],
  jump_kick: [-36, 20, 30, 40, -80, 20, 94, 0, 30, -118], jump_kick0: [30, -34, -50, 30, -60, 20, 60, -100, -10, -70],
  uppercut: [-16, 20, 174, 4, -40, 50, 60, -90, -16, -14], uppercut0: [42, -40, -36, 60, 10, 90, 66, -88, -20, -66],
  sweep: [-38, -52, -50, 0, -100, 0, 86, 0, 60, -120], sweep0: [26, -44, 40, 60, -20, 60, 50, -100, 0, -90],
  grab: [30, -8, 96, -6, 84, -4, 48, -38, -38, -4], grab0: [2, -10, -20, 60, -30, 60, 26, -36, -24, -24], toss: [-24, -4, 168, 6, 158, 10, 30, -24, -30, -14],
  cheese_throw: [26, -8, 90, 0, -60, 30, 46, -36, -40, -4], cheese_throw2: [22, -8, -40, 40, 90, 0, 46, -36, -40, -4], cheese_throw0: [-16, -10, -70, -40, -86, -30, 24, -26, -34, -18],
  fondue: [20, -20, 92, -2, 86, 0, 54, -52, -44, -8], fondue0: [18, -28, -50, 70, -64, 84, 56, -64, -38, -26],
  block: [16, -20, 74, 100, 58, 112, 44, -52, -38, -20], parry: [16, -18, 118, 40, -70, 50, 52, -48, -46, -10], parry1: [-4, -8, 70, 110, 40, 120, 30, -34, -30, -20], dodge: [-20, 0, 60, 110, 40, 110, 80, -120, 60, -120],
  dash: [54, 6, -80, 10, -104, 6, 70, -92, -46, -30], sidestep: [22, -22, 60, 70, -50, 50, 50, -70, -40, -40], fly0: [30, -36, -40, 20, -60, 20, 50, -84, -20, -74], rise: [-4, 14, 10, 14, -10, 14, 12, -26, -10, -30],
  charge: [-10, -22, 40, 96, -58, 80, 48, -52, -46, -16], charge0: [30, -34, 20, 120, 0, 120, 56, -74, -36, -54], nibble: [2, -10, 118, 118, 30, 70, 26, -28, -26, -18],
  win: [-6, 4, 172, 4, -30, 60, 22, -8, -22, -8], sad: [36, -26, 8, 4, 2, 4, 34, -60, -14, -46]
}
S.instinct = S.scrap = S.jab2; S.instinct0 = S.jab0; S.scrap0 = S.uppercut0 || S.jab0; S.rest = S.charge; S.retreat = S.dodge
// Shoulders turn into each blow: degrees around the spine, wind-up then strike.
const TWIST = { jab: [-30, 38], instinct: [40, -40], scrap: [60, -55], kick: [50, -40], jump_kick: [-20, 30], uppercut: [-45, 50], sweep: [40, -30], grab: [-20, 0], cheese_throw: [-40, 30], fondue: [-55, 10], parry: [-30, 45], block: [10, 10] }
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
    for (const q of [-1, 1]) for (let k = 0; k < 5; k++) { const r = new T3.Mesh(rockGeo, toon(SCENES[i].spot === '#ff7a10' ? '#57302a' : SCENES[i].ground)); r.scale.set(1.5 + seeded(k + i), 1.3 + seeded(k * 2 + i) * 2.4, 1.5); r.position.set(q * (12.4 + seeded(k) * .8), .7, -5 + k * 1.7); r.rotation.set(k, k * 2, 0); r.castShadow = true; add(r) }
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
  // Mice in the stands. They bounce when something lands and throw cheese at anyone who stalls.
  const CROWD = 96, crowd = ['body', 'ear', 'ear'].map((k, i) => { const m = new T3.InstancedMesh(new T3.SphereGeometry(i ? .27 : .5, 10, 8), toon('#fff'), CROWD); m.frustumCulled = false; scene.add(m); return m }), seats = []
  for (let i = 0; i < CROWD; i++) { const row = i % 3, x = (Math.floor(i / 3) - 15.5) * 1.05 + row * .4; seats.push({ x, y: .45 + row * .75, z: -8.4 - row * 1.3, k: seeded(i) }); const c = new T3.Color(['#e8d8c8', '#b7a7c8', '#8f8aa8', '#f0c9a0'][i % 4]); crowd.forEach(m => m.setColorAt(i, c)) }
  const stand = new T3.Group(); for (let r = 0; r < 3; r++) { const b = new T3.Mesh(new T3.BoxGeometry(36, .75 * (r + 1), 1.3), toon('#4a2f45')); b.position.set(0, .375 * (r + 1) - .35, -8.4 - r * 1.3); stand.add(b) } scene.add(stand)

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
  // Every joint angle is a spring that chases a target pose, so nothing ever snaps. Feet stay planted with two-bone IK
  // and step when the body leaves them behind. At impact, IK pulls the striking hand or foot onto the opponent.
  const capsule = (r, l) => new T3.CapsuleGeometry(r, l, 4, 10), UP = V3(0, 1, 0), FWD = V3(1, 0, 0), F = { a: {}, b: {} }, CH = 11
  for (const s of SIDES) {
    const f = F[s], g = f.g = new T3.Group(), body = f.body = new T3.Group(), rig = f.rig = new T3.Group(); f.face = s === 'a' ? 1 : -1; scene.add(g); g.add(body); body.add(rig); body.position.y = PIV; rig.position.y = -PIV; body.rotation.order = 'YXZ'
    f.skin = toon('#fff'); f.gi = toon('#fff'); f.skinE = new T3.Color(0); f.giE = new T3.Color(0); f.hairM = toon('#15101f', { emissive: '#000' }); f.white = toon('#f6efe0')
    const part = (geo, mat, grow = 1) => { const m = new T3.Mesh(geo, mat), o = new T3.Mesh(geo, INK); m.castShadow = true; geo.computeBoundingSphere(); const k = geo.boundingSphere.radius; o.scale.setScalar(1 + .05 / Math.max(.18, k) * grow); m.add(o); rig.add(m); return m }
    const bone = (a, b, len, r, mat) => ({ a, b, len: len * U, m: part(capsule(r, len * U), mat, .9) })
    f.bones = [bone('hip', 'neck', 58, .185, f.gi), bone('sh1', 'e1', 33, .1, f.skin), bone('e1', 'h1', 31, .092, f.skin), bone('sh2', 'e2', 33, .1, f.skin), bone('e2', 'h2', 31, .092, f.skin), bone('hp1', 'k1', 41, .12, f.gi), bone('k1', 'f1', 40, .105, f.gi), bone('hp2', 'k2', 41, .12, f.gi), bone('k2', 'f2', 40, .105, f.gi)]
    f.balls = [['h1', .16, f.white], ['h2', .16, f.white], ['f1', .165, f.white], ['f2', .165, f.white], ['sh1', .13, f.gi], ['sh2', .13, f.gi]].map(([j, r, m]) => ({ j, m: part(new T3.SphereGeometry(r, 14, 10), m) }))
    f.balls.forEach(b => b.j[0] === 'f' && b.m.scale.set(1.62, .8, 1.12))
    f.head = new T3.Group(); rig.add(f.head)
    const skull = part(new T3.SphereGeometry(.37, 22, 16), f.skin); rig.remove(skull); f.head.add(skull)
    f.eyes = [-1, 1].map(z => { const e = new T3.Mesh(new T3.SphereGeometry(.085, 10, 8), new T3.MeshBasicMaterial({ color: '#0c0714' })); e.scale.set(.5, 1, .8); e.position.set(.33, .04, z * .14); const b = new T3.Mesh(new T3.BoxGeometry(.05, .05, .2), INK.clone()); b.material.side = T3.FrontSide; b.position.set(.35, .15, z * .15); b.rotation.x = z * .5; f.head.add(e, b); return e })
    const band = new T3.Mesh(new T3.TorusGeometry(.355, .05, 8, 24), f.white); band.rotation.x = Math.PI / 2; band.position.y = .15; f.head.add(band)
    f.hair = new T3.Group(); f.head.add(f.hair)
    // Fighter a has a wild mane, fighter b a tall flame. Both shoot up in the golden form.
    const spikes = s === 'a' ? [[0, .95, 0], [.5, .8, .2], [.4, .8, -.25], [-.5, .9, .3], [-.55, .9, -.3], [-1, .8, 0], [-1.35, .7, .25], [-1.35, .7, -.25], [-.1, .85, .5], [-.1, .85, -.5]] : [[.15, 1.25, 0], [-.2, 1.35, .12], [-.2, 1.35, -.12], [.35, 1, .2], [.35, 1, -.2], [-.55, 1.1, 0], [-.4, .9, .35], [-.4, .9, -.35]]
    f.spikes = spikes.map(([lean, len, side]) => { const geo = new T3.ConeGeometry(.17, len * .8, 7); geo.translate(0, len * .4 + .22, 0); const h = new T3.Mesh(geo, f.hairM), o = new T3.Mesh(geo, INK); o.scale.set(1.16, 1.04, 1.16); h.add(o); h.castShadow = true; h.rotation.set(side * 1.2, 0, -lean); h.userData = { lean, side }; f.hair.add(h); return h })
    f.tail = Array.from({ length: 2 }, () => { const geo = new T3.PlaneGeometry(1, .13, 8, 1); geo.translate(-.5, 0, 0); const m = new T3.Mesh(geo, toon('#fff', { side: T3.DoubleSide })); m.position.set(-.34, .13, 0); f.head.add(m); return m })
    f.belt = new T3.Mesh(new T3.CylinderGeometry(.215, .215, .13, 14), f.white); rig.add(f.belt)
    f.auraU = { t: clockU, c: { value: new T3.Color() }, a: { value: 0 }, seed: { value: s === 'a' ? 0 : 9 } }
    f.aura = new T3.Mesh(new T3.PlaneGeometry(4.6, 6.6), new T3.ShaderMaterial({ uniforms: f.auraU, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, vertexShader: VUV, fragmentShader: `varying vec2 vUv;uniform float t,a,seed;uniform vec3 c;${NOISE}
      void main(){vec2 p=(vUv-vec2(.5,.36))*vec2(2.,2.3);float w=fbm(vec2(p.x*3.4+seed,p.y*2.2-t*4.2));p.x+=(w-.47)*(.35+max(0.,p.y)*.75);
      float r=length(vec2(p.x*(1.25+max(0.,p.y)*.9),p.y*(p.y<0.?1.6:.62)));float o=smoothstep(.98,.5,r),i=smoothstep(.12,.72,r);
      float streak=.55+.75*fbm(vec2(p.x*9.+seed,p.y*1.6-t*7.));float v=o*(.05+i*streak)*a;gl_FragColor=vec4(c*v*1.05,v);}` })); f.aura.renderOrder = -1; scene.add(f.aura)
    f.shield = new T3.Mesh(new T3.IcosahedronGeometry(1.75, 2), new T3.MeshBasicMaterial({ color: hot('#7fd4ff', 1.4), wireframe: true, transparent: true, opacity: 0, blending: T3.AdditiveBlending, depthWrite: false })); scene.add(f.shield)
    f.ghosts = Array.from({ length: 6 }, () => { const m = new T3.LineSegments(new T3.BufferGeometry().setAttribute('position', new T3.BufferAttribute(new Float32Array(54), 3)), new T3.LineBasicMaterial({ transparent: true, blending: T3.AdditiveBlending, depthWrite: false, fog: false })); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); return { m, l: 0 } })
    // The attack zone on the ground during a wind-up, and the spot below a flier.
    f.zoneU = { c: { value: new T3.Color() }, k: { value: 0 }, a: { value: 0 }, round: { value: 0 }, asp: { value: 1 } }
    f.zone = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.ShaderMaterial({ uniforms: f.zoneU, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, blending: T3.AdditiveBlending, vertexShader: VUV, fragmentShader: `varying vec2 vUv;uniform vec3 c;uniform float k,a,round,asp;
      void main(){vec2 q=vUv;float e,f;if(round>.5){float r=length(q-.5)*2.;e=smoothstep(.1,.0,abs(r-.92))+smoothstep(.1,0.,abs(r-(1.-k)*.9));f=step(r,.92)*.22;}
      else{vec2 d=min(q,1.-q)*vec2(asp,1.);e=smoothstep(.09,.03,min(d.x,d.y));float ch=step(.5,fract(q.x*asp*1.2-abs(q.y-.5)*1.2-k*2.));f=step(q.x,k)*(.2+.35*ch);}
      float v=clamp(e+f,0.,1.)*a;gl_FragColor=vec4(c*v*1.5,v);}` })); f.zone.rotation.order = 'YXZ'; f.zone.rotation.x = -Math.PI / 2; f.zone.visible = false; scene.add(f.zone)
    f.tether = new T3.Mesh(new T3.CylinderGeometry(.02, .02, 1, 5), add('#fff', { opacity: .35 })); f.spot = new T3.Mesh(new T3.RingGeometry(.5, .6, 28), add('#fff', { opacity: .6 })); f.spot.rotation.x = -Math.PI / 2; scene.add(f.tether, f.spot)
    Object.assign(f, { q: [...S.idle, 0], v: new Array(CH).fill(0), P: V3(X(s === 'a' ? 4 : 8), 0, 0), yaw: s === 'a' ? 0 : Math.PI, spin: 0, flip: 0, nod: 0, nodV: 0, jolt: V3(), joltV: V3(), feet: [1, 2].map(() => ({ p: V3(), from: V3(), to: V3(), k: 1, w: 0 })), reach: 0, limp: 0, lay: null, muscle: [15, 6], rag: { w: 0, p: null, v: {} }, hp: 100, st: 4, power: 0, sup: 0, glow: 0, fly: false, limit: false, z: 0, x: s === 'a' ? 4 : 8, j: {} })
  }
  function paint(s, color) { const f = F[s]; if (f.color === color) return; f.color = color; f.skin.color.set(color).lerp(new T3.Color('#ffffff'), .25); f.skin.emissive.set(color).multiplyScalar(.22); f.gi.color.set(color).multiplyScalar(.62); f.gi.emissive.set(color).multiplyScalar(.1); f.skinE = f.skin.emissive.clone(); f.giE = f.gi.emissive.clone(); f.tail.forEach(t => t.material.color.set(color)); f.zoneU.c.value.set(color); f.spot.material.color.set(color); $('arena').style.setProperty('--' + s, color); for (const k of ['d', 'c']) $(k + s).style.setProperty('--c', color) }
  // Two fighters may pick nearly the same colour. Then b gets the opposite hue, in the arena only.
  function apart(a, b) { const x = {}, y = {}, c = new T3.Color(b); new T3.Color(a).getHSL(x); c.getHSL(y); const d = Math.abs(x.h - y.h); return Math.min(d, 1 - d) < .14 ? '#' + c.setHSL((x.h + .5) % 1, Math.max(.75, y.s), cl(y.l, .5, .65)).getHexString() : b }
  const DEG = Math.PI / 180
  /** Forward kinematics: a pose becomes joint positions. The fighter looks along +x. */
  function joints(p) {
    const v = (o, a, l) => [o[0] + Math.sin(a * DEG) * l, o[1] + Math.cos(a * DEG) * l], d = (o, a, l) => v(o, 180 - a, l)
    const solve = lift => { const hip = [0, 78 + lift], neck = v(hip, p[0], 62), sh = v(neck, 180 + p[0], 9), e1 = d(sh, p[2], 33), h1 = d(e1, p[2] + p[3], 31), e2 = d(sh, p[4], 33), h2 = d(e2, p[4] + p[5], 31), k1 = d(hip, p[6], 41), f1 = d(k1, p[6] + p[7], 40), k2 = d(hip, p[8], 41), f2 = d(k2, p[8] + p[9], 40); return { hip, neck, head: v(neck, p[0] * .7, 24), sh1: sh, sh2: sh, e1, h1, e2, h2, hp1: hip, hp2: hip, k1, f1, k2, f2 } }
    let j = solve(p[1]); const low = Math.min(...Object.values(j).map(q => q[1])) - 8; if (low < 0) j = solve(p[1] - low)
    const tw = (p[10] || 0) * DEG, ht = -tw * .4, off = { sh1: [tw, .23, 0], e1: [tw, .23, .06], h1: [tw, .23, -.03], sh2: [tw, -.23, 0], e2: [tw, -.23, -.06], h2: [tw, -.23, .03], hp1: [ht, .12, 0], k1: [ht, .12, .06], f1: [ht, .12, .05], hp2: [ht, -.12, 0], k2: [ht, -.12, -.06], f2: [ht, -.12, -.05] }, o = {}
    for (const k in j) { const [a, r, z] = off[k] || [0, 0, 0]; o[k] = V3(j[k][0] * U + Math.sin(a) * r, j[k][1] * U, Math.cos(a) * r + z) }
    return o
  }
  /** Two-bone IK: puts the end of a limb on a target and bends the middle joint toward the pole. */
  const ik1 = V3(), ik2 = V3(), ik3 = V3(), BASIS = new T3.Matrix4(), WHITE = new T3.Color(.8, .76, .7)
  function limb(root, mid, end, target, l1, l2, pole, w) {
    if (w <= .001) return; ik1.copy(target).sub(root); const len = ik1.length(), d = cl(len, Math.abs(l1 - l2) + .03, l1 + l2 - .015); if (len < .001) return; ik1.divideScalar(len)
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); ik2.copy(pole).addScaledVector(ik1, -pole.dot(ik1)); if (ik2.lengthSq() < 1e-6) ik2.set(0, 0, 1); ik2.normalize()
    const m = root.clone().addScaledVector(ik1, a).addScaledVector(ik2, h), e = root.clone().addScaledVector(ik1, d); mid.lerp(m, w); end.lerp(e, w)
  }
  function chase(f, target, w, dt) { const e = Math.exp(-w * dt); for (let i = 0; i < CH; i++) { const goal = target[i] ?? 0, d = f.q[i] - goal, k = (f.v[i] + w * d) * dt; f.v[i] = (f.v[i] - w * k) * e; f.q[i] = goal + (d + k) * e } }
  const world = (f, j) => f.rig.localToWorld(f.j[j].clone()), chest = f => world(f, 'neck').lerp(world(f, 'hip'), .35)
  // Falling is physics: the hips follow the path of the fight, everything else is a body of points and sticks with weight.
  // Weak muscles pull it toward the current pose, so it tumbles, hits the floor and settles instead of snapping flat.
  const REST = joints([...S.idle, 0]), PARTS = Object.keys(REST), CORE = new Set(['neck', 'head', 'sh1', 'sh2', 'hp1', 'hp2'])
  const STICKS = [['hip', 'neck'], ['neck', 'head'], ['neck', 'sh1'], ['neck', 'sh2'], ['sh1', 'sh2'], ['hip', 'sh1'], ['hip', 'sh2'], ['head', 'sh1'], ['head', 'sh2'], ['hip', 'hp1'], ['hip', 'hp2'], ['hp1', 'hp2'], ['neck', 'hp1'], ['neck', 'hp2'], ['sh1', 'e1'], ['e1', 'h1'], ['sh2', 'e2'], ['e2', 'h2'], ['hp1', 'k1'], ['k1', 'f1'], ['hp2', 'k2'], ['k2', 'f2']].map(([a, b]) => [a, b, REST[a].distanceTo(REST[b]), a === 'hip'])
  const APART = [['hp1', 'f1', .95], ['hp2', 'f2', .95], ['sh1', 'h1', .5], ['sh2', 'h2', .5], ['k1', 'k2', .24], ['f1', 'f2', .34], ['head', 'h1', .46], ['head', 'h2', .46], ['head', 'k1', .75], ['head', 'k2', .75], ['hip', 'head', 1.35]], SIZE = { head: .36, hip: .2, neck: .2, sh1: .17, sh2: .17, f1: .13, f2: .13 }
  function ragdoll(f, dt, j) {
    const R = f.rag, goal = {}; for (const k of PARTS) goal[k] = f.rig.localToWorld(j[k].clone()); const want = f.limp || 0; R.w = lerp(R.w, want, cl(dt * (want > R.w ? 34 : 6.5)))
    if (!R.p || R.w < .015 && !want) { const h = Math.max(dt, .004); for (const k of PARTS) { const old = R.p?.[k]; R.v[k] = old ? goal[k].clone().sub(old).divideScalar(h).clampLength(0, 14) : V3() } R.p = goal; if (R.w < .015) R.w = 0; return }
    const p = R.p, v = R.v, n = 3, h = dt / n, [core, limb_] = f.muscle; if (h > 1e-5) for (let i = 0; i < n; i++) {
      const was = {}; for (const k of PARTS) { was[k] = p[k].clone(); if (k === 'hip') { p.hip.lerp(goal.hip, 1 / (n - i)); continue } v[k].y -= 17 * h; v[k].multiplyScalar(Math.exp(-1.5 * h)); p[k].addScaledVector(v[k], h).lerp(goal[k], 1 - Math.exp(-(CORE.has(k) ? core : limb_) * h)) }
      for (let q = 0; q < 7; q++) {
        for (const [a, b, len, pin] of STICKS) { ik1.copy(p[b]).sub(p[a]); const d = ik1.length() || .001, c = (d - len) / d; if (pin) p[b].addScaledVector(ik1, -c); else { p[a].addScaledVector(ik1, c * .5); p[b].addScaledVector(ik1, -c * .5) } }
        for (const [a, b, min] of APART) { ik1.copy(p[b]).sub(p[a]); const d = ik1.length() || .001; if (d < min) { const c = (d - min) / d * .5; if (a !== 'hip') p[a].addScaledVector(ik1, c); p[b].addScaledVector(ik1, a === 'hip' ? -c * 2 : -c) } }
        for (const k of PARTS) { const y = SIZE[k] || .11; if (p[k].y < y) p[k].y = y }
      }
      for (const k of PARTS) { v[k].copy(p[k]).sub(was[k]).divideScalar(h).clampLength(0, 22); if (p[k].y < (SIZE[k] || .11) + .02) { v[k].x *= Math.exp(-9 * h); v[k].z *= Math.exp(-9 * h); if (v[k].y < 0) v[k].y = 0 } }
    }
    for (const k of PARTS) j[k].lerp(f.rig.worldToLocal(ik1.copy(p[k])), R.w)
  }
  function build(f, dt, o) {
    // A blow leaves a short springy jolt in the body and the neck.
    const e = Math.exp(-7 * dt); f.joltV.addScaledVector(f.jolt, -190 * dt).multiplyScalar(e); f.jolt.addScaledVector(f.joltV, dt); f.nodV = (f.nodV - f.nod * 260 * dt) * Math.exp(-9 * dt); f.nod = cl(f.nod + f.nodV * dt, -1.1, 1.1)
    if (f.struck > 0) f.struck -= stop > 0 ? 1 / 60 * PACE * speed : dt; { const w = calm ? 0 : cl((f.struck || 0) * 22); f.skin.emissive.copy(f.skinE).lerp(WHITE, w); f.gi.emissive.copy(f.giE).lerp(WHITE, w); f.white.emissive.copy(WHITE).multiplyScalar(w) }
    f.g.position.copy(f.P).add(f.jolt); if (stop > 0 && f.buzz && !calm && !paused) f.g.position.add(ik1.set(rnd(1, -1), rnd(.5, -.5), rnd(.6, -.6)).multiplyScalar(f.buzz)); else if (stop <= 0) f.buzz = 0; if (f.g.position.y < 0) f.g.position.y = 0; f.g.rotation.y = f.yaw; f.body.rotation.set(0, f.spin, f.flip); f.g.updateMatrixWorld(true)
    const j = f.j = joints(f.q), [thigh, shin] = [41 * U, 40 * U], [arm, fore] = [33 * U, 31 * U]
    f.feet.forEach((q, i) => {
      const n = i + 1, home = f.rig.localToWorld(j['f' + n].clone()); home.y = .15
      const want = f.planted && f.P.y < .08 && !f.spin && !f.flip ? 1 : 0; if (!want || q.w < .02) { q.p.copy(home); q.k = 1 } q.w = lerp(q.w, want, cl(dt * 16))
      if (q.k < 1) { q.k = Math.min(1, q.k + dt / .15); q.to.lerp(home, cl(dt * 12)); q.p.lerpVectors(q.from, q.to, q.k); q.p.y = .15 + Math.sin(q.k * Math.PI) * .32 }
      else if (q.p.distanceTo(home) > .42 && f.feet[1 - i].k >= .55) { q.k = 0; q.from.copy(q.p); q.to.copy(home) }
      limb(j['hp' + n], j['k' + n], j['f' + n], f.rig.worldToLocal(q.p.clone()), thigh, shin, FWD, q.w)
    })
    if (f.reach > .01 && o?.j.neck) { const m = f.ev?.move, aim = m === 'sweep' ? world(o, 'f1') : m === 'jab' || m === 'uppercut' || m === 'instinct' || m === 'scrap' ? world(o, 'head') : chest(o), t = f.rig.worldToLocal(aim), back = V3(-.4, -1, 0)
      if (m === 'kick' || m === 'jump_kick' || m === 'sweep') limb(j.hp1, j.k1, j.f1, t, thigh, shin, UP, f.reach); else { const right = m === 'instinct' || m === 'scrap' || f.swap; limb(j[right ? 'sh2' : 'sh1'], j[right ? 'e2' : 'e1'], j[right ? 'h2' : 'h1'], t, arm, fore, back, f.reach); if (m === 'grab') limb(j.sh2, j.e2, j.h2, t, arm, fore, back, f.reach) } }
    ragdoll(f, dt, j)
    for (const b of f.bones) { const len = b.m.position.copy(j[b.b]).sub(j[b.a]).length() || .01; b.m.quaternion.setFromUnitVectors(UP, b.m.position.divideScalar(len)); b.m.position.copy(j[b.a]).add(j[b.b]).multiplyScalar(.5) }
    f.balls.forEach(b => { b.m.position.copy(j[b.j]); if (b.j[0] !== 'f') return; const n = b.j[1], flat = f.feet[n - 1].w * (1 - f.rag.w); ik1.copy(j['k' + n]).sub(j[b.j]).normalize().lerp(UP, flat).normalize(); ik2.copy(FWD).addScaledVector(ik1, -ik1.x); if (ik2.lengthSq() < .02) ik2.set(0, 1, 0).addScaledVector(ik1, -ik1.y); ik2.normalize(); b.m.quaternion.setFromRotationMatrix(BASIS.makeBasis(ik2, ik1, ik3.crossVectors(ik2, ik1))); b.m.position.addScaledVector(ik2, .1) }); f.head.position.copy(j.head); { const w = f.rag.w, look = o ? Math.atan2(o.P.y - f.P.y, Math.max(1.5, Math.hypot(o.P.x - f.P.x, o.P.z - f.P.z))) * .55 : 0; ik1.copy(j.head).sub(j.neck); const roll = Math.atan2(-ik1.x, ik1.y); f.head.rotation.set(Math.atan2(ik1.z, Math.hypot(ik1.x, ik1.y)) * w, (f.q[10] || 0) * DEG * -.2 * (1 - w), lerp(-f.q[0] * DEG * .55 + f.nod + look, roll + f.nod * .3, w)) }
    f.belt.position.copy(j.hip).lerp(j.neck, .1); f.belt.quaternion.copy(f.bones[0].m.quaternion)
    const up = f.sup; f.spikes.forEach((h, i) => { h.rotation.z = -h.userData.lean * (1 - up * .55) + Math.sin(clock * (7 + up * 12) + i) * (.04 + up * .05) + f.nod * .25; h.scale.set(1 + up * .15, 1 + up * .45, 1 + up * .15) })
    f.tail.forEach((t, i) => { const a = t.geometry.attributes.position; for (let k = 0; k < a.count; k++) { const q = -a.getX(k); a.setZ(k, Math.sin(clock * 11 - q * 7 + i) * .16 * q); a.setY(k, (k < 9 ? .065 : -.065) - q * (.25 + i * .3) + Math.sin(clock * 8 - q * 5 + i * 2) * .12 * q) } a.needsUpdate = true })
    f.hairM.color.set('#1b1426').lerp(tmpC.set('#ffd21a'), up); f.hairM.emissive.set('#ffb000').multiplyScalar(up * .9); f.eyes.forEach(e => e.material.color.set('#0c0714').lerp(hot('#3affd0', 1.6), up)); f.g.updateMatrixWorld(true)
  }
  function ghost(f, life = .4) { if (calm || !f.j.hip) return; const g = f.ghosts[f.gn = ((f.gn || 0) + 1) % 6]; g.l = g.life = life; const a = g.m.geometry.attributes.position; f.bones.forEach((b, i) => { a.setXYZ(i * 2, ...f.j[b.a].toArray()); a.setXYZ(i * 2 + 1, ...f.j[b.b].toArray()) }); a.needsUpdate = true; g.m.matrix.copy(f.rig.matrixWorld); g.m.matrixWorldNeedsUpdate = true; g.m.material.color.copy(hot(f.color || '#fff', 2.5)) }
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
    if (arts[m]) return arts[m]; const pose = S[{ fly: 'rise' }[m] || m] || S.idle, j = joints([...pose, 0]), P = k => `${(j[k].x * 24).toFixed(1)},${(-j[k].y * 24).toFixed(1)}`, L = (...k) => `<polyline points="${k.map(P).join(' ')}"/>`, [hx, hy] = P('head').split(',').map(Number)
    const mark = { cheese_throw: '<path d="M44-52l16-7v12zM58-36l12-5v9z"/>', fondue: '<path d="M38-58L90-72v36L38-46z"/>', block: '<path d="M34-88q22 40 0 80" class="o"/>', parry: '<path d="M36-84q20 36 0 70M46-78q16 30 0 58" class="o"/>', fly: '<path d="M-26 4v-26M0 10v-20M26 4v-26" class="o"/>', dash: '<path d="M-80-50h40M-86-34h40M-78-18h34" class="o"/>', sidestep: '<path d="M-38 4q38 18 76 0m-10-8l10 8-12 7" class="o"/>', charge: '<path d="M-44 0q-16-50 10-98 0 30 34 -8 34 38 34 8 26 48 10 98" class="o"/>', dodge: '<path d="M-58-70l12 12M-64-40h16M-58-10l12-12" class="o"/>', nibble: '<path d="M22-68l20-9v15z"/>', uppercut: '<path d="M34-20q14-50 0-88" class="o"/>', kick: '<path d="M10-24q50 0 58-46" class="o"/>', sweep: '<path d="M-20 6q50 10 80-6" class="o"/>' }[m] || ''
    const spikes = `<path class="h" d="M${hx - 9} ${hy - 2}l-7-13 8 5 0-14 7 11 7-13 1 15 9-6-6 15z"/>`
    return arts[m] = `<svg viewBox="-62 -112 124 122" aria-hidden="true"><g class="m">${mark}</g><g class="s">${L('hip', 'neck')}${L('sh2', 'e2', 'h2')}${L('hp2', 'k2', 'f2')}${L('sh1', 'e1', 'h1')}${L('hp1', 'k1', 'f1')}</g>${spikes}<circle cx="${hx}" cy="${hy}" r="9"/></svg>`
  }
  const rule = makeRules({ rules: get('/api/rules'), art, names: s => [F[s].name, F[other(s)].name] }), when = (w, saw) => /^after /.test(w) ? `<span>${esc(w)}</span>` : rule.cond(w, saw)
  const head = c => `<header><b>${c.name && c.at ? esc(c.name) : title(c.move)}</b><i>${icon('stamina')}${rule.data?.moves[c.move]?.cost ?? ''}</i></header>`
  const oldCard = (c, i, cls = '') => `<div class="cd k-${KIND[c.move] || 'move'} ${cls}" data-i="${i}" data-t="card">${head(c)}${art(c.move)}<div class="if">${c.when?.length ? c.when.map(w => when(w)).join('') : '<span class="any">always</span>'}</div>${c.then ? `<div class="ch y">✓ ${title(c.then)}</div>` : ''}${c.else ? `<div class="ch n">✗ ${title(c.else)}</div>` : ''}<footer>${c.name ? esc(c.name) : ''}<u>R${c.round}</u></footer></div>`
  // A gate shows its conditions in order; a move shows where the spark leaves. Matches from before the boards keep their old cards.
  // take: the way the spark went. Conditions above it were false, the ones below were never looked at.
  const branch = (c, take, saw) => exits(c).map(([w, go]) => `<div class="br w${w} ${String(take) === String(w) ? 'take' : ''}" data-b="${w}"><u>${w === 'else' ? 'E' : w + 1}</u>${w === 'else' ? '<span class="cond">else</span>' : rule.cond(c.if[w].test, take === 'else' || w <= take ? saw : null)}<s>${ARROW[go]}</s></div>`).join('')
  const card = (c, i, cls = '', take, saw) => c.if ? `<div class="cd gate ${cls}" data-i="${i}" data-t="card" ${/show|dealt/.test(cls) ? '' : 'tabindex="0"'}><header><b>${icon('gate')}${c.name ? esc(c.name) : 'Gate'}</b><i>${c.at}</i></header><div class="brs">${branch(c, take, saw)}</div></div>`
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
    if (key === 'dmg') return sum(d)
    if (key === 'beat' && d.b != null) { const i = +d.b, b = i <= (watched[ri] ?? -1) && M.rounds[ri].beats[i], hot = i > 15 ? 'overtime' : i > 11 ? 'meltdown' : ''; return { icon: 'beat', title: `Beat ${i + 1}`, html: (b ? `<ol class="ways">${SIDES.map(q => `<li><i class="dot2 ${q}"></i><div><b>${esc(F[q].name)}</b> <button class="tl" data-t="move:${b[q].move}">${title(b[q].move)}</button>${b[q].result ? ` · ${b[q].result}` : ''}${b[q].dmg ? `<span class="to">${icon('damage')}${hurt(i, q, b[q].dmg)} damage</span>` : ''}${b[q].boo ? `<span class="to">${icon('crowd')} ${rule.link(`${b[q].boo} from the crowd`, '')}</span>` : ''}</div></li>`).join('')}</ol>` : '<p>Not watched yet. Click to jump here.</p>') + (hot ? `<p>${rule.link(hot === 'overtime' ? 'Part of overtime.' : 'Part of the meltdown.', '')}</p>` : '') } }
    if (key === 'pile') { const deck = M.rounds[ri].decks[s], under = deck.map((c, i) => [c, i]).filter(([c]) => c.at === d.x).slice(0, -1), g = rule.explain('pile', d, s); return { ...g, html: g.html + `<p>Under this one: ${under.map(([c]) => c.if ? 'a gate' : `<button class="tl" data-t="move:${c.move}">${title(c.move)}</button>`).join(', ')}.</p>` } }
    const c = rule.explain(key, d, s), f = F[s], o = F[other(s)], now = { 'f:my_hp': f.hp, 'f:opp_hp': o.hp, 'f:my_stamina': f.st, 'f:opp_stamina': o.st, 'f:my_power': f.power + 1 + 'k', 'f:opp_power': o.power + 1 + 'k' }[key]
    return c && now !== undefined && phase !== 'end' ? { ...c, html: `<p class="now2">Now <b>${now}</b></p>` + c.html } : c
  }
  dressIcons(document); const hints = tips($('arena'), explain)

  /* ---------- playback ---------- */
  const SPEEDS = [.25, .5, 1, 2], PACE = .5 // the fight's own clock runs at half a second per second at 1x
  let M = null, ri = 0, bi = -1, t = 0, dur = 1.3, phase = 'wait', speed = 1, turns = false, skip = false, held = false, paused = false, last = 0, clock = 0, stop = 0, slow = 1, hitDone = false, cued = {}, shot = 0, boomed = false, tale = []
  let shake = 0, flash = 0, inv = 0, punch = 0, dark = 0, lines = 0, cheer = 0, bubbles = [], pops = [], timers = []
  const kickP = V3(), kickV = V3() // a spring that the blows push the camera with
  const camP = V3(0, 4, 16), camL = V3(0, 2, 0), wantP = V3(), wantL = V3()
  rule.ready.then(() => { if (M && M.rounds[ri] && phase !== 'wait') decks(M.rounds[ri]) }).catch(() => { })
  const after = (sec, fn) => timers.push({ l: sec, fn }), cue = (k, at, fn) => { if (!cued[k] && t >= at) { cued[k] = 1; fn() } }
  function pop(s, p, cls = '', color = '#fff', size = 34, life = 1) { const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = s; el.style.color = color; $('pops').append(el); if (pops.length > 22) pops.shift().el.remove(); pops.push({ el, p: p.clone(), l: life, life, size, rot: rnd(5, -5), rise: rnd(1.5, .8) }) }
  function clear() { pops.forEach(p => p.el.remove()); pops = []; $('count').className = ''; melt = 0; timers = []; tale = []; pp.forEach(p => p.l = 0); rk.forEach(r => r.l = 0);[...rings.list, ...orbs.list, ...stars.list, ...F.a.ghosts, ...F.b.ghosts].forEach(r => { r.l = 0; r.m.visible = false }); craters.list.forEach(c => c.m.visible = false); shake = flash = inv = punch = lines = stop = 0; kickP.set(0, 0, 0); kickV.set(0, 0, 0); for (const s of SIDES) F[s].struck = F[s].buzz = 0 }
  const put = (id, h) => { const el = $(id); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h } }, line = (a, b = '') => put('msg', a ? `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}` : '')

  async function poll() {
    try {
      M = await get(`/api/match/${mid}/replay`)
      for (const s of SIDES) if (M[s]) { F[s].name = M[s].name; paint(s, s === 'b' ? apart(M.a.color, M.b.color) : M.a.color); $('n' + s).textContent = M[s].name }
      document.title = M.b ? `${M.a.name} vs ${M.b.name} | The Big Cheese` : 'The Big Cheese'
      const tabs = M.rounds.length + M.status; if ($('jump').dataset.k !== tabs) $('jump').dataset.k = tabs, $('jump').innerHTML = M.rounds.map((r, i) => `<button data-i="${i}" data-t="round" aria-label="Round ${i + 1}">${i + 1}</button>`).join('') + (M.status === 'done' ? `<button data-i="end" data-t="crown" aria-label="Finale">${icon('crown')}</button>` : ''); mark()
      if (phase === 'wait') { if (M.rounds.length > ri) begin(ri); else if (M.status === 'done') ending() }
    } catch (e) { if (e.message === '404') { phase = 'missing'; return } }
    if (!M || M.status !== 'done') setTimeout(poll, 1500)
  }
  const done = {}
  const mark = () => document.querySelectorAll('#jump button').forEach(b => { const q = M.rounds[+b.dataset.i], known = q && done[b.dataset.i]; b.classList.toggle('wa', !!known && q.winner === 'a'); b.classList.toggle('wb', !!known && q.winner === 'b'); b.classList.toggle('ko', !!known && q.ko); b.classList.toggle('on', phase === 'end' ? b.dataset.i === 'end' : phase !== 'wait' && +b.dataset.i === ri) })
  function reset(s, x) { const f = F[s]; Object.assign(f, { ev: null, stunned: false, limit: false, x, z: 0, fly: false, air: false, spin: 0, flip: 0, nod: 0, nodV: 0, reach: 0, sup: 0, limp: 0, lay: null, rag: { w: 0, p: null, v: {} }, yaw: s === 'a' ? 0 : Math.PI }); f.P.set(X(x), 0, 0); f.jolt.set(0, 0, 0); f.joltV.set(0, 0, 0); f.q = [...S.idle, 0]; f.v.fill(0); f.feet.forEach(q => { q.w = 0; q.k = 1 }) }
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
      nets[s] = [makeBoard($('d' + s).querySelector('.full'), r.decks[s], { start: `<b>START</b>${art(dry())}${rule.stats(dry())}`, html: (c, i) => card(c, i, c.round === r.round ? 'new' : '') }), makeBoard($('c' + s).querySelector('.small'), r.decks[s], { mini: true, start: art(dry()), html: (c, i) => c.if ? `<i class="gate" data-i="${i}" data-t="card">${icon('gate')}</i>` : `<i class="k-${KIND[c.move]}" data-i="${i}" data-t="card">${art(c.move)}</i>` })]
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
    const r = M.rounds[ri]; bi++; t = 0; skip = held = false; hitDone = false; slow = 1; cued = {}; tale = []
    if (bi >= r.beats.length) { phase = 'outro'; dur = 1; mark1('a'); mark1('b'); best(r); done[ri] = 1; mark(); for (const s of SIDES) { const f = F[s]; f.ev = null; f.spin = f.flip = 0 } sound.heat(0); if (r.ko) sound.play('cheer'); else { sound.music(0); sound.play('decision'); after(1.55, () => { sound.play(r.winner ? 'cheer' : 'gong') }) } if (r.winner) for (let i = 0; i < r.prize + r.bonus; i++) after((r.ko ? .3 : 1.7) + i * .16, () => { sound.play('wedge', i); burst(V3(F[r.winner].P.x, 5, 0), 16, [GOLD, '#ff9f1c'], 5) }); return }
    if (nets) { for (const s of SIDES) { F[s].ev = null; F[s].spin = F[s].flip = 0 } ways(); tripEnd = Math.max(tripEnd, countdown()); return } fight()
  }
  /** Where the spark waits: the card of the last beat that was not lost to a stun, and whether that move worked. */
  function waits(s, n = bi) { const b = M.rounds[ri].beats, o = other(s); for (let k = n - 1; k >= 0; k--) { const e = b[k][s]; if (e.move === 'stunned') continue; const p = b[n]?.[s].path?.[0]; return [e.card, p?.card === e.card && e.card != null ? p.exit !== 'miss' : true] } return [null, true] }
  const dry = () => M.rounds.some(r => r.beats.some(b => SIDES.some(s => b[s].move === 'instinct'))) ? 'instinct' : 'scrap' // matches from before the START card
  /** Why the spark came back to START, in a few words. */
  function reason(s, e) {
    const why = (e.path || []).filter(q => q.why), deck = M.rounds[ri].decks[s]; if (!why.length) return 'no move on this way'; const q = why.find(q => /stamina/.test(q.why)) || why[0], n = title(deck[q.card].move)
    return /stamina/.test(q.why) ? `too tired for ${n}` : /guarded/.test(q.why) ? 'no guard twice in a row' : /uses/.test(q.why) ? `${n} is used up` : /lane/.test(q.why) ? `no free lane to ${n}` : `already flying`
  }
  const could = (s, n) => { const [from, worked] = waits(s, n), net = nets[s][0], can = M.rounds[ri].beats[n][s].could, near = net.reach(from, worked, can), deck = M.rounds[ri].decks[s]; return { from, near, text: (can || [...near.cards]).map(i => term(i == null ? dry() : deck[i].move)).filter((x, i, a) => a.indexOf(x) === i).join(' or ') || term(dry()), start: !can || can.includes(null) } }
  let trip = {}, tripEnd = 0
  const heat = () => phase === 'beat' || phase === 'route' ? M.rounds[ri].beats[bi]?.heat || 1 : 1
  /** The finale of a round: the last four beats count down on screen, overtime has its own banner. */
  function countdown() {
    const n = bi + 1, h = heat(), low = Math.min(F.a.hp, F.b.hp); sound.energy(low < 30 ? 3 : low < 65 ? 2 : bi > 1 ? 1 : 0); if (h <= 1) { sound.heat(0); return 0 } const over = n > 16, left = 17 - n, first = n === 13 || n === 17
    $('count').innerHTML = over ? `<small>${first ? 'Nobody fell' : 'Still standing'}</small><b class="ot">OVERTIME</b><i>damage ×${h}</i>` : `<small>${first ? 'MELTDOWN' : left === 1 ? 'Last beat' : 'Finish it'}</small><b>${left}</b><i>damage ×${h}</i>`
    const wait = paused ? 0 : sound.strike(over ? 5 : 5 - left, first), later = wait * speed * PACE // the number appears on the strike
    $('count').className = ''; $('count').style.animationDelay = wait.toFixed(3) + 's'; void $('count').offsetWidth; $('count').className = first ? 'go long' : 'go'; after(later, () => { cheer = Math.max(cheer, .6); if (!calm) { shake = Math.max(shake, first ? .4 : .18); punch = Math.max(punch, .4) } })
    return later + (first ? 1.7 : .85)
  }
  function ways() { // The sparks run through the pipes before the blow: gates first, then the move.
    phase = 'route'; t = 0; tripEnd = Math.max(0, ...SIDES.map(s => F[s].lay != null && !F[s].stunned && F[s].hp > 0 ? .78 - F[s].lay : 0)); const b = M.rounds[ri].beats[bi]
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
  function fight() {
    const r = M.rounds[ri]; t = 0; hitDone = false; cued = {}; tale = []; phase = 'beat'
    watched[ri] = Math.max(watched[ri] ?? -1, bi - 1)
    if (nets) for (const s of SIDES) { const e = r.beats[bi][s]; const down = e.move === 'stunned'; if (e.move === 'instinct' || e.move === 'scrap' || down) { nets[s].forEach(n => n.paint({ start: !down && 'now', lit: trip[s]?.lit, pipes: trip[s]?.pipes, now: down ? could(s, bi).from : null })); $('c' + s).querySelector('.play').innerHTML = `<div class="cd k-${down ? 'guard' : 'start'} show ${down ? 'none' : ''}" data-t="${down ? 'stunned' : 'start'}"><header><b>${title(e.move)}</b>${down ? '' : '<i>START</i>'}</header>${art(down ? 'kneel' : e.move)}${down ? '' : rule.stats(e.move)}<div class="if"><span class="any">${down ? 'loses this beat' : reason(s, e)}</span></div></div>` } say(s, down ? 'Stunned' : 'Plays ' + term(e.move) + (e.move === 'scrap' ? ': ' + reason(s, e) : '')) }
    const b = r.beats[bi]; for (const s of SIDES) { const f = F[s]; f.was = f.stunned; f.ev = b[s]; f.spin = f.flip = 0; mark1(s, b[s]) } plan()
    const loud = SIDES.some(s => b[s].dmg || b[s].boo || ATT(b[s])); dur = SIDES.some(s => b[s].move === 'fondue') ? 2.7 : SIDES.some(s => b[s].dmg >= 18) ? 1.7 : SIDES.some(s => b[s].dmg || b[s].boo) ? 1.35 : loud ? 1.12 : .92
    shot = SIDES.some(s => b[s].move === 'fondue') ? 9 : Math.floor(seeded(ri * 31 + bi) * 5); if (SIDES.some(s => b[s].via === 'then')) sound.play('chain')
    if (r.ko && bi === r.beats.length - 1) { slow = .5; dur = Math.max(dur, 1.9) }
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
    for (const s of SIDES) { const f = F[s], e = f.ev; f.from = f.P.clone(); f.aloft = e.move === 'fly' || f.fly && !e.dive && e.move !== 'stunned'; f.mid = V3(X(e.at ?? e.x), f.aloft ? FLY : 0, (e.z || 0) * LZ); f.to = V3(X(e.x), e.air ? FLY : 0, (e.z || 0) * LZ); f.fly = !!e.air }
    const both = SIDES.every(s => touch(F[s].ev))
    for (const s of SIDES) {
      const f = F[s], o = F[other(s)], e = f.ev; f.con = f.mid.clone(); if (!melee(e)) continue; const d = f.mid.clone().sub(o.mid).setY(0); if (d.lengthSq() < .01) d.set(-f.face, 0, 0); d.normalize()
      const r = { jab: 1, instinct: 1, scrap: 1, kick: 1.45, jump_kick: 1.35, sweep: 1.35, uppercut: .85, grab: .85 }[e.move]
      if (touch(e)) { const c = both ? f.mid.clone().add(o.mid).multiplyScalar(.5) : o.mid; f.con.copy(c).addScaledVector(d, both ? r * .55 : r); f.con.y = Math.max(f.mid.y, o.mid.y) - (o.mid.y > f.mid.y ? .35 : 0) } else f.con.addScaledVector(d, e.result === 'stuffed' ? -.5 : -.9)
    }
  }
  function ending() { phase = 'end'; t = 0; bubbles = []; boomed = false; clear(); setScene(5); sun.color.set('#fff3d0'); hemi.color.set('#ffe9c0'); hemi.groundColor.set('#8a5aa0'); sceneI = -1; mark1('a'); mark1('b'); mark(); sound.music(0); sound.play('dragon'); for (const s of SIDES) { reset(s, s === 'a' ? 5 : 7); Object.assign(F[s], { power: 5, hp: 100 }) } }

  /* ---------- what happened, in words ---------- */
  const short = s => F[s].name.length > 18 ? F[s].name.slice(0, 17) + '…' : F[s].name
  const hurt = (n, s, d) => d ? ` <em class="dm" data-t="dmg" data-b="${n}" data-x="${s}">−${d}</em>` : '', booed = (n, s, d) => ` <em class="dm" data-t="dmg" data-b="${n}" data-x="${s}" data-k="boo">−${d}</em>`
  /** Why an attack reached nobody. p is the beat before. */
  function missed(b, p, s) {
    const o = other(s), e = b[s], v = b[o], up = q => b[q].move === 'fly' || !!p?.[q].air && !b[q].dive && b[q].move !== 'stunned'
    return v.result === 'slipped' ? 'circled away' : Math.abs((e.z || 0) - (v.z || 0)) > (e.move === 'kick' ? 1 : 0) ? 'wrong lane' : up(o) && !up(s) || v.move === 'jump_kick' ? 'rival in the air' : 'too far away'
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
    const tags = [e.move === 'scrap' && tag('start', reason(s, e)), e.flank && tag('flank', 'flank', 'up'), e.dive && tag('dive', 'dive', 'up'), v.splat && tag('wall', 'into the wall', 'up'), e.move === 'scrap' && e.result === 'hit' && tag('stamina', '+2 stamina', 'up'), e.limit && tag('limit', 'limit break', 'up'), e.stunned && tag('stunned', 'down next beat', 'dn'), e.boo && `<span class="tg dn"><span data-t="crowd">crowd</span>${booed(n, s, e.boo)}</span>`, r.ko && n === r.beats.length - 1 && e.hp <= 0 && tag('ko', 'K.O.', 'dn')].filter(Boolean)
    return `<div class="en ${s}" data-s="${s}"><span class="mvi k-${KIND[e.move] || 'move'}" data-t="${e.move === 'stunned' ? 'stunned' : 'move:' + e.move}">${art(e.move === 'stunned' ? 'kneel' : e.move)}</span><div><b>${term(e.move)}</b> <span class="wh">${what}</span>${tags.length ? `<div class="tgs">${tags.join('')}</div>` : ''}</div><span class="lh" data-t="f:my_hp">${icon('hp')}${e.hp}</span></div>`
  }
  /** The fight log: every beat you have watched, the newest on top. */
  function logs() {
    const r = M.rounds[ri], seen = watched[ri] ?? -1, box = $('log'), k = [ri, seen, bi, phase === 'intro', phase === 'outro'].join(); if (box.dataset.k === k) return; box.dataset.k = k; const list = box.querySelector('.rows'), was = list.scrollHeight, top = list.scrollTop, at = r.beats.slice(0, seen + 1)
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
      if (e.limit) out.push(`${n} breaks the limit!`)
    } if (!out.length) out.push(SIDES.map(s => `<b class="${s}">${esc(short(s))}</b> ${title(b[s].move)}`).join(' · ')); return out.slice(0, 3)
  }

  /* ---------- impact ---------- */
  const weight = dmg => cl(Math.sqrt(Math.max(0, dmg - 3) / 42)), panOf = p => cl(pv.copy(p).project(camera).x, -1, 1) * .6 // 5 damage is .2, 10 is .4, 18 is .6, 30 is .8, 45 is 1
  /** One landed blow. Everything grows with its weight h: freeze, camera, light, sparks and sound. d is the direction of the force. */
  function slam(p, h, color, d, move, side) {
    const bigHit = h >= .59, floor = V3(p.x, .1, p.z), n = Math.round(8 + h * 34); burst(p, n, [color, '#ffffff', GOLD], 9 + h * 12); spray(p, d, Math.round(4 + h * 15), ['#ffffff', color, GOLD], 11 + h * 17); star(p, color, 1.1 + h * 2.3, .07 + h * .05); if (h > .35) orb(p, color, 1 + h * 3, .24 + h * .2); ring(p, '#ffffff', 1.4 + h * 4.4, { life: .24 + h * .24 }); if (p.y < 3 && h > .3) ring(p, color, 1.5 + h * 8.5, { flat: true, life: .35 + h * .35 })
    if (p.y < 3.4) { debris(floor, Math.round(h * 26), 3 + h * 7); if (bigHit) crater(p.x, .8 + h * 1.6, p.z); if (h > .45 && !calm) for (let i = 0; i < 18; i++) { const a = rnd(TAU), v = 3 + h * 6; spark(V3(p.x, .15, p.z), V3(Math.cos(a) * v, rnd(1.2, .2), Math.sin(a) * v), '#c9b79d', rnd(.8, .35), rnd(.7, .35), 0, 3.4) } }
    shake = Math.max(shake, .08 + h * .72); stop = Math.max(stop, .045 + h * .15); punch = Math.max(punch, .15 + h); if (!calm) kickV.addScaledVector(d, 5 + h * 26); if (bigHit) { inv = .05; flash = Math.max(flash, .1 + h * .15); lines = h }
    flashLight.position.copy(p); flashLight.position.z += 4; flashLight.color.set(color); flashLight.intensity = 10 + h * 38; cheer = Math.max(cheer, .3 + h); sound.play('impact', { move, h, side }, panOf(p)); if (h > .78) after(.36, () => sound.play('ooh'))
  }
  /** Pushes a body: the direction and the place of the blow decide how it folds. */
  function react(f, o, move, power) {
    const d = f.P.clone().sub(o.P).setY(0).normalize(), k = .6 + power; f.joltV.addScaledVector(d, 5 * k); const low = move === 'sweep', up = move === 'uppercut', gut = move === 'kick' || move === 'grab'; f.nodV += (up ? 16 : gut ? -9 : 12) * k
    const kick = low ? [900, -500, 500, 300, -500, 200, 1100, 200, 900, 100, 200] : gut ? [900, 0, 500, -400, 500, -300, 300, -300, -200, 0, -300] : up ? [-900, 500, -900, -200, -700, 0, 400, -300, 200, -400, 300] : [-800, 0, -500, 300, -700, -200, 200, -200, -100, -200, 700]
    kick.forEach((v, i) => { const q = v * k * rnd(1.15, .85); f.v[i] += q; f.q[i] += q * .026 }); f.jolt.addScaledVector(d, .1 + power * .2); f.nod = cl(f.nod + f.nodV * .02, -1, 1); f.struck = .05 + power * .06; f.buzz = .03 + power * .1 // the frozen frame shows the blow, not the moment before it
  }
  function impact() {
    const r = M.rounds[ri], b = r.beats[bi]; hitDone = true; watched[ri] = Math.max(watched[ri] ?? -1, bi); $('count').className = ''; tale = story(b)
    for (const s of SIDES) {
      const o = other(s), e = b[s], me = F[s], op = F[o], col = me.color, res = e.result, p = chest(op).lerp(world(me, e.move === 'kick' || e.move === 'jump_kick' || e.move === 'sweep' ? 'f1' : 'h1'), touch(e) ? .4 : 0), top = V3(op.P.x, op.P.y + 4, op.P.z), mine = y => V3(me.P.x, me.P.y + y, me.P.z)
      if (res === 'hit') { const strong = e.dmg >= 18, ki = e.move === 'fondue' || e.move === 'cheese_throw'; const h = weight(e.dmg), d = op.P.clone().sub(me.P).setY(0).normalize(); d.y = e.dive ? -.8 : { uppercut: 1.1, grab: -.6, sweep: -.25, jump_kick: -.2 }[e.move] || .12; slam(p, h, ki ? GOLD : col, d.normalize(), e.move, s); react(op, me, e.move, h); pop('-' + e.dmg, top, 'dmg', '#fff', 36 + Math.min(40, e.dmg)); if (e.move === 'scrap') pop('SECOND WIND', V3(me.P.x, me.P.y + 4.4, me.P.z), 'word', '#3fd0ff', 30); if (e.flank) pop('FLANKED', V3(op.P.x, op.P.y + 5, op.P.z), 'word', '#9ff', 34); if (e.dive) pop('DIVE!', V3(op.P.x, op.P.y + 5.6, op.P.z), 'word', '#9ff', 34); if (strong && (s === 'a' || !(b.a.result === 'hit' && b.a.dmg >= 18))) pop(WORDS[(bi + ri + e.dmg) % 8], V3(op.P.x, op.P.y + 5.1, op.P.z), 'word', GOLD, 58, 1.3) }
      else if (res === 'blocked') { ring(p, '#9fe0ff', 2.6); orb(V3(op.P.x, op.P.y + 1.8, op.P.z), '#7fd4ff', 2.3); burst(p, 14, ['#bfe6ff'], 6); pop('BLOCK -' + e.dmg, top, '', '#bfe6ff', 28); op.joltV.addScaledVector(op.P.clone().sub(me.P).setY(0).normalize(), 3); { const h = weight(e.dmg * 2.5), d = op.P.clone().sub(me.P).setY(0).normalize(); star(p, '#9fe0ff', 1.6 + h * 1.6); spray(p, d.clone().multiplyScalar(-1), 8, ['#e8f7ff', '#7fd4ff'], 12); stop = Math.max(stop, .05 + h * .04); shake = Math.max(shake, .14 + h * .2); if (!calm) kickV.addScaledVector(d, 6 + h * 8); op.buzz = .04; sound.play('block', { h }, panOf(p)) } }
      else if (res === 'parry') { const q = me.P.clone().lerp(op.P, .4); q.y += 2.2; ring(q, '#fff', 4.5); ring(q, '#aef', 2.6, { life: .3 }); orb(q, '#9fd8ff', 2.4); burst(q, 60, ['#fff', col, '#aef'], 14); flash = Math.max(flash, .45); shake = Math.max(shake, .5); stop = .16; punch = 1; lines = .8; pop('COUNTER -' + e.dmg, top, 'dmg', '#fff', 46); react(op, me, 'jab', .8); star(q, '#bfefff', 3.4, .13); if (!calm) kickV.addScaledVector(op.P.clone().sub(me.P).setY(0).normalize(), 22); sound.play('parry', null, panOf(q)) }
      else if (res === 'dodged') { pop('VANISHED!', top, '', '#bfffd5', 30); sound.play('vanish') }
      else if (res === 'slipped') { pop('SLIPPED!', mine(4), '', '#bfffd5', 30); sound.play('vanish') }
      else if (res === 'stuffed') { pop('STUFFED', mine(4.2), '', '#ff9f1c', 30); if (e.move === 'fondue') { burst(mine(2), 60, [GOLD, '#ff7a1a'], 10); orb(mine(2), '#ff7a1a', 2.6) } }
      else if (res === 'whiff') { pop('miss', mine(3.6), '', '#ffffffb0', 22); if (e.move !== 'fondue') sound.play('swing') }
      else if (res === 'healed') { pop('+' + (e.hp - me.hp), mine(4), 'dmg', '#7cf25a', 46); burst(mine(1.6), 50, ['#7cf25a', GOLD], 4, { grav: 5, life: 1.2 }); ring(mine(0), '#7cf25a', 3, { flat: true }); sound.play('eat') }
      else if (res === 'interrupted') pop('SNACK RUINED', mine(4.6), '', '#ff4d6d', 28)
      if (e.boo) { pop('BOO! -' + e.boo, mine(4.9), 'word', GOLD, 44, 1.2); burst(mine(2.6), 26, [GOLD, '#ff9f1c', '#e8a90c'], 7); me.nodV += 10; me.joltV.z += 4; shake = Math.max(shake, .2); cheer = 1; sound.play('boo'); if (e.hp <= 0) { pop('BURIED IN CHEESE', mine(3), 'word', '#fff2a0', 46, 1.8); for (let k = 0; k < 5; k++) after(k * .07, () => { burst(mine(3.4 - k * .5), 34, [GOLD, '#ff9f1c', '#e8a90c'], 6); debris(mine(1), 7, 6) }) } }
      if (e.splat) after(.3, () => { const q = V3(X(e.x) - me.face * .9, 1.6, me.P.z); pop('WALL SPLAT', V3(X(e.x), 5.4, me.P.z), 'word', '#ff4d6d', 42, 1.1); burst(q, 60, [GOLD, '#fff'], 12); debris(q, 34, 10); ring(q, '#fff', 4.5); me.joltV.x += me.face * 7; me.nodV += 12; shake = Math.max(shake, .8); stop = Math.max(stop, .1); star(q, '#fff', 3.2, .13); if (!calm) kickV.x -= me.face * 26; me.struck = .06; sound.play('wall', null, panOf(q)) })
      if ((e.move === 'charge' || e.move === 'rest') && !b[o].dmg) { pop(me.rich ? 'POWER +1' : 'POWER UP', mine(4.6), 'word', col, 36); ring(mine(0), col, 4.5, { flat: true, life: .7 }); orb(mine(1.6), col, 2.4, .35); burst(mine(.3), 40, [col, '#fff'], 7, { grav: 6, life: 1 }); shake = Math.max(shake, .22) }
      if (e.move === 'fly') { ring(V3(me.P.x, 0, me.P.z), '#fff', 4, { flat: true }); debris(V3(me.P.x, .1, me.P.z), 8, 5) }
      if (e.limit) after(.45, () => { pop('LIMIT BREAK', mine(5.4), 'word', '#fff2a0', 54, 1.5); ring(mine(0), GOLD, 8, { flat: true, life: .9 }); orb(mine(1.8), GOLD, 5, .7); burst(mine(1), 90, [GOLD, '#fff'], 12, { grav: 4, life: 1.2 }); debris(mine(0), 26, 8); lines = Math.max(lines, .7); shake = Math.max(shake, .5); sound.play('power'); cheer = 1.4 })
    }
    for (const s of SIDES) { const f = F[s], e = b[s], was = f.power; Object.assign(f, { hp: e.hp, st: e.st, stunned: e.stunned, power: e.power ?? 0 }); if (e.limit) f.limit = true; if (was < 9 && f.power >= 9) after(.6, () => { pop("IT'S OVER 9000!", V3(f.P.x, f.P.y + 6, f.P.z), 'word', GOLD, 48, 1.6); sound.play('power') }) }
    if (r.ko && bi === r.beats.length - 1) { const l = F[other(r.winner)], p = V3(l.P.x, l.P.y + 1.6, l.P.z); flash = .55; shake = 1.5; stop = .35; inv = .12; punch = 1.6; lines = 1; orb(p, GOLD, 9, .8); ring(p, GOLD, 16, { life: 1.1 }); ring(p, '#fff', 20, { flat: true, life: 1.2 }); burst(p, 170, ['#fff', GOLD, '#ff4d6d'], 30, { life: 1.6 }); debris(p, 60, 14); crater(p.x, 3.6, p.z); line('K.O.'); after(1.5, () => line('')); cheer = 2; sound.music(0); sound.play('ko') }
    if (calm) { shake = flash = inv = punch = lines = 0 }
  }

  /* ---------- movement and poses ---------- */
  const inout = t => { t = cl(t); return t * t * (3 - 2 * t) }, bell = (t, a, b) => t <= a || t >= b ? 0 : Math.sin((t - a) / (b - a) * Math.PI)
  const hurtBy = o => o.ev.result === 'hit' || o.ev.result === 'parry', thrown = o => o.ev.result === 'hit' && (o.ev.dmg >= 18 && o.ev.move !== 'fondue' || o.ev.move === 'grab' || F[other(o === F.a ? 'a' : 'b')].ev.splat)
  const FALL = .72 // the part of a throw that is flight; the rest is the bounce
  /** Back on the feet: lie, sit up, one knee, stand. Runs on its own clock, so it carries over from beat to beat. */
  const getUp = f => f.lay < .22 ? [S.down, 13, 0] : f.lay < .5 ? [S.situp, 9, 14] : f.lay < .8 ? [S.kneel, 9.5, -10] : [S.crouch, 11, 0]
  function falling(f, o, s, dt) {
    const e = f.ev, beaten = phase === 'beat' && e && t >= HIT && hurtBy(o), buried = phase === 'beat' && e?.boo && t >= HIT && f.hp <= 0, over = buried || beaten && (thrown(o) || f.stunned || f.hp <= 0) && !(o.ev.move === 'fondue' && t < .84), air = beaten && thrown(o)
    if (phase === 'beat' && e && t < HIT && t > .02 && e.move !== 'stunned') f.lay = null
    if (over && f.lay == null && t > (air ? HIT + .5 * FALL : o.ev.move === 'fondue' ? .88 : HIT + .2)) { f.lay = 0; if (!paused) { const h = f.hp <= 0 ? 1 : air ? .65 : .3; sound.play('thud', { h }, panOf(f.P)); shake = Math.max(shake, calm ? 0 : .12 + h * .4); if (!calm) kickV.y -= 5 + h * 12; ring(V3(f.P.x, 0, f.P.z), '#fff', f.hp <= 0 ? 5 : 2.6, { flat: true, life: .45 }); for (let i = 0; i < 16; i++) { const a = rnd(TAU); spark(V3(f.P.x + Math.cos(a) * .5, .12, f.P.z + Math.sin(a) * .5), V3(Math.cos(a) * rnd(5, 2), rnd(1.4, .3), Math.sin(a) * rnd(4, 1)), '#b9a88f', rnd(.9, .4), rnd(.8, .4), 0, 3) } } }
    if (f.lay != null && !f.stunned && (f.hp > 0 || phase === 'outro' && M.rounds[ri].winner === s && t > .7)) { // the winner of a double knockout gets up again
      const was = f.lay; f.lay += dt; if (was < .22 && f.lay >= .22) sound.play('rise'); if (f.lay > .98) f.lay = null }
    f.limp = f.lay != null ? f.lay < .22 ? 1 : 0 : over ? 1 : beaten && t < .66 ? .5 : phase === 'beat' && e?.boo && t >= HIT && t < .6 ? .4 : 0
    f.muscle = f.hp <= 0 ? f.lay == null ? [11, 4] : [5, 1.6] : f.lay != null ? [9, 4] : air ? [15, 6] : over ? [12, 6] : [24, 12]
  }
  function travel(f, o) { // Position on the path of this beat.
    const e = f.ev, m = e.move, hit = hurtBy(o), far = thrown(o), P = f.P; f.spin = f.flip = 0
    if (t < HIT) {
      const back = melee(e) ? .28 * Math.sin(cl(t / .17) * Math.PI / 2) * (t < .17 ? 1 : 0) : 0, k = melee(e) ? cl((t - .17) / (HIT - .17)) ** 2.1 : inout(t / .36); P.lerpVectors(f.from, f.con, k)
      if (back || melee(e) && t < .3) P.addScaledVector(ik1.copy(f.from).sub(f.con).setY(0).normalize(), .28 * Math.sin(cl(t / .2) * Math.PI / 2) * (1 - k))
      const u = cl((t - .16) / (HIT - .16)); if (m === 'jump_kick') { P.y += Math.sin(u * Math.PI) ** .8 * 2; f.flip = -TAU * inout(u / .8) }
      if (e.dive) P.y = lerp(f.from.y, f.con.y, u ** 3); if (m === 'kick') f.spin = -TAU * inout((t - .2) / .24); if (m === 'sidestep') { f.spin = f.face * TAU * inout(t / .36); P.y += bell(t, 0, .36) * .5 }
      if (m === 'dodge' || m === 'retreat' || m === 'nibble') { f.flip = TAU * inout((t - .04) / .32); P.y += bell(t, .02, .37) * 1.5 } if (m === 'uppercut') f.spin = TAU * inout((t - .3) / .3)
      if (f.spin && Math.abs(f.spin) >= TAU - .01) f.spin = 0; if (f.flip && Math.abs(f.flip) >= TAU - .01) f.flip = 0; return
    }
    if (hit) {
      const u = cl((t - HIT) / (far ? .5 : .3)), k = 1 - (1 - u) ** 2.4, land = cl(u / FALL), high = o.ev.move === 'uppercut' ? 2.7 : f.hp <= 0 ? 2.3 : 1.45; P.lerpVectors(f.con, f.to, k)
      P.y = f.to.y > .1 ? f.to.y : lerp(f.con.y, 0, land * land) + (far ? Math.sin(land * Math.PI) * high + bell(u, FALL, 1) * .2 : 0)
      if (far && land < 1) f.flip = (o.ev.move === 'grab' ? -TAU : TAU) * land * (e.splat || high < 1.5 && o.ev.move !== 'grab' ? 0 : 1)
    }
    else { const hold = o.ev.result === 'hit' ? 0 : melee(e) ? .16 : 0, u = inout((t - HIT - hold) / .32); P.lerpVectors(f.con, f.to, u); if (m === 'uppercut') { if (touch(e)) P.y += bell(t, HIT, .86) * 1.5; f.spin = TAU * inout((t - .3) / .3); if (f.spin >= TAU - .01) f.spin = 0 } }
  }
  /** The pose to chase right now, how hard to chase it, and the turn of the shoulders. */
  function goal(f, o, s) {
    const bob = Math.sin(clock * 5 + (s === 'a' ? 0 : 2)), sway = Math.sin(clock * 1.7 + (s === 'a' ? 1 : 4)), base = (f.P.y > 1.2 ? S.hover : S.idle).slice(); base[0] += sway * 2.5; base[1] += bob * 3 + sway * 1.5; base[6] += sway * 3; base[8] += sway * 3; base[2] += bob * 6; base[4] -= bob * 5
    if (phase === 'intro') return [t < 2.7 ? S.face : base, 9, 0]
    if (f.lay != null) return getUp(f)
    if (phase === 'route') return [f.stunned ? S.down : base, 10, 0]
    if (phase === 'outro') { const r = M.rounds[ri], w = r.winner; if (!r.ko && t < 1.5) return [base, 9, 0]; return !w ? [base, 9, 0] : w === s ? [S.win, 9, 0] : [r.ko ? S.down : S.sad, 8, 0] }
    if (phase !== 'beat' || !f.ev) return [base, 10, 0]
    const e = f.ev, m = e.move, tw = TWIST[m] || [0, 0], hit = t >= HIT && hurtBy(o)
    if (m === 'stunned' && !hit) return [base, 10, 0]
    if (hit) { const down = f.stunned || f.hp <= 0; if (o.ev.move === 'fondue' && t < .84) return [S.burn, 14, Math.sin(clock * 50) * 8]; if (thrown(o)) return [S.fly, 15, 20]; if (down) return t < .5 ? [S.hurt, 16, 0] : [S.down, 12, 0]; return t < .64 ? [['kick', 'grab', 'sweep'].includes(o.ev.move) ? S.gut : S.hurt, 10, 15] : [base, 10, 0] }
    if (e.boo && t >= HIT && (t < .66 || f.hp <= 0)) return [f.hp <= 0 && t > .56 ? S.down : S.gut, 12, 20]
    if (e.dive && t < HIT - .08) return [t < .16 ? S.hover : S.jump_kick0, 18, 0]
    if (m === 'fly') return t < .16 ? [S.fly0, 24, 0] : t < .5 ? [S.rise, 16, 0] : [S.hover, 9, 0]
    if (m === 'sidestep') return t < .4 ? [S.sidestep, 18, 0] : [base, 11, 0]
    if (t < HIT - .07) { const w = (S[m + '0'] || S[m] || base).slice(); if (m === 'charge' || m === 'fondue' || m === 'rest') w[1] += Math.sin(clock * 60) * 3; return [w, 22, tw[0]] }
    if (m === 'jab' && touch(e) && t < .66) { f.swap = Math.floor((t - HIT + .07) * 17) % 2 === 1; return [f.swap ? S.jab2 : S.jab, 60, f.swap ? -36 : 38] }
    if (m === 'cheese_throw' && t < .62) { const q = Math.floor((t - HIT + .16) * 14) % 2; return [q ? S.cheese_throw2 : S.cheese_throw, 48, q ? -30 : 30] }
    if (m === 'grab' && touch(e) && t > HIT + .06 && t < .74) return [S.toss, 20, 0]
    if (m === 'parry' && e.result !== 'parry') return t < .7 ? [S.parry1, 14, tw[0]] : [base, 10, 0]
    if (m === 'charge' || m === 'rest') { const w = S.charge.slice(); w[1] += Math.sin(clock * 55) * 2.5; return t < .82 ? [w, 24, 0] : [base, 10, 0] }
    return t < (m === 'fondue' ? .84 : .68) ? [S[m] || base, 52, tw[1]] : [base, 10, 0]
  }
  function zone(f, e) { // Lights up the ground that an attack is about to cover.
    const reach = { jab: 2, instinct: 2, scrap: 2, sweep: 2, kick: 3, uppercut: 2, grab: 2, jump_kick: 5, cheese_throw: 9, fondue: 5 }[e.move], on = phase === 'beat' && reach && t < HIT + .06; f.zone.visible = !!on; if (!on) return
    const U0 = f.zoneU; U0.k.value = cl(t / HIT); U0.a.value = cl(t / .1) * (t > HIT ? .4 : .75); const leap = e.move === 'jump_kick'; U0.round.value = leap ? 1 : 0
    if (leap) { f.zone.position.set(f.con.x + Math.cos(f.yaw) * 1.2, .04, f.con.z); f.zone.scale.set(3, 3, 1); f.zone.rotation.y = 0; return }
    const len = reach * TILE + .6, wide = e.move === 'kick' ? LZ * 2.7 : e.move === 'fondue' ? 1.9 : 1.25, z = touch(e) || e.move === 'fondue' || e.move === 'cheese_throw' ? f.con.z : f.mid.z; U0.asp.value = len / wide; f.zone.scale.set(len, wide, 1); f.zone.rotation.y = f.face > 0 ? 0 : Math.PI; f.zone.position.set((t < .2 ? f.P.x : f.mid.x) + f.face * len / 2, .04, z)
  }
  const near = (from, to) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }
  function fighters(dt) {
    for (const s of SIDES) {
      const f = F[s], o = F[other(s)], e = f.ev; let hide = false; f.planted = true
      if (phase === 'beat' && e) {
        travel(f, o); const m = e.move
        if (['dash', 'dodge'].includes(m) && t > .1 && t < .25 && !calm) hide = true
        if (['dash', 'jump_kick', 'dodge'].includes(m)) cue('v' + s, .08, () => { sound.play(m === 'dash' ? 'dash' : 'vanish'); ring(V3(f.P.x, f.P.y + 1.7, f.P.z), '#fff', 1.7, { life: .25 }) })
        if (melee(e)) cue('s' + s, .24, () => sound.play('swing', { h: HEFT[m] || .3, d: (HIT - .24) * dur / speed / PACE }, panOf(f.P))); if (m === 'fly') cue('u' + s, .14, () => sound.play('dash')); if (m === 'sidestep' || m === 'nibble') cue('u' + s, .04, () => sound.play('swing'))
        if (m === 'charge' || m === 'rest') { cue('r' + s, .04, () => sound.play('power')); if (Math.random() < dt * 50) levitate(f.P.x, f.P.z) }
        if (m === 'fondue') { cue('f' + s, 0, () => sound.play('charge', Math.min(4, dur * HIT / speed / PACE))); if (t < HIT && Math.random() < dt * 70) levitate(f.P.x, f.P.z); if (e.result !== 'stuffed') cue('b' + s, HIT - .04, () => sound.play('beam', Math.min(4, dur * .4 / speed / PACE))) }
        if (m === 'cheese_throw') cue('c' + s, .24, () => sound.play('blast'))
        const quick = f.from.distanceTo(f.con) > 1.6 || f.spin || f.flip; if (quick && t > .08 && t < .62) { f.gt = (f.gt || 0) - dt; if (f.gt <= 0) { ghost(f, .3); f.gt = .035 } }
        if (m === 'dash' && t < .36) for (let i = 0; i < 2; i++) spark(V3(f.P.x, f.P.y + .15, f.P.z + rnd(.4, -.4)), V3(-f.face * rnd(6, 2), rnd(3), rnd(1, -1)), '#cdbfae', .5, .5, 0)
        if (thrown(o) && t > HIT && t < .8) spark(V3(f.P.x, f.P.y + 1.4, f.P.z), V3(rnd(1, -1), rnd(1, -1), rnd(1, -1)), '#ffffff', .5, .35, 0)
        f.planted = !(t > .12 && t < .7 && ['kick', 'jump_kick', 'sweep', 'uppercut', 'dash', 'dodge', 'sidestep', 'fly', 'nibble', 'retreat'].includes(m)) && !(t >= HIT && hurtBy(o) && (thrown(o) || f.stunned || f.hp <= 0)) && !(m === 'stunned' && t < .6)
        f.reach = lerp(f.reach, touch(e) && t > HIT - .07 && t < (m === 'jab' ? .64 : m === 'grab' ? .5 : .56) ? 1 : 0, cl(dt * 26))
        if (m === 'jab' && touch(e) && e.result !== 'parried' && t > HIT && t < .64) cue('j' + s + Math.floor(t * 17), HIT, () => { const q = world(o, 'head'); burst(q, 7, ['#fff', f.color], 6); star(q, f.color, 1.1, .08); o.nodV += rnd(9, 5); o.jolt.x += f.face * .05; sound.play('tap', null, panOf(q)) })
      } else { f.reach = 0; if (phase === 'outro') { f.P.y = lerp(f.P.y, 0, cl(dt * 7)); f.planted = M.rounds[ri].winner === s || !M.rounds[ri].ko } }
      f.g.visible = !hide; zone(f, e || {})
      const want = Math.atan2(-(o.P.z - f.P.z), o.P.x - f.P.x); if (!f.flip) f.yaw += near(f.yaw, want) * cl(dt * 12)
      falling(f, o, s, dt); if (f.lay != null || f.limp > .6) f.planted = false
      const [p, w, tw] = goal(f, o, s); chase(f, [...p, tw], w, dt)
      const target = phase === 'end' ? M.winner === s || !M.winner ? 1 : 0 : phase === 'outro' ? M.rounds[ri].winner === s ? 1 : 0 : phase === 'intro' ? 0 : f.hp > 0 && (f.limit || f.power >= 7) ? 1 : 0; f.sup = lerp(f.sup, target, cl(dt * 7))
    }
    for (const s of SIDES) {
      const f = F[s], e = f.ev, o = F[other(s)]; build(f, dt, o)
      const charging = phase === 'beat' && e && t < .7 && ['charge', 'rest', 'fondue'].includes(e.move) ? 1 : 0; dress(s, dt, f.hp <= 0 ? 0 : phase === 'intro' ? .4 : .2 + f.power * .06 + f.sup * .4 + charging * .4, charging)
      const guard = phase === 'beat' && e && (e.move === 'block' || e.move === 'parry') ? cl(bell(t, .04, .86) * 1.4) : 0; f.shield.visible = guard > .01; f.shield.position.copy(f.P); f.shield.position.y += 1.75; f.shield.rotation.y = clock * 1.5; f.shield.material.opacity = guard * (e?.move === 'parry' ? .22 : .34); f.shield.material.color.copy(hot(e?.move === 'parry' ? '#ffffff' : '#7fd4ff', 1.4)); f.shield.scale.setScalar(.86 + guard * .14); if (phase !== 'beat' || !e) continue
      if (e.move === 'stunned' && t < .75) { const h = world(f, 'head'); for (let k = 0; k < 3; k++) wedge(V3(h.x + Math.cos(clock * 5 + k * 2.1) * .7, h.y + .6, h.z + Math.sin(clock * 5 + k * 2.1) * .7), .42, clock * 3 + k) }
      if (e.move === 'nibble' && t > .3 && t < .85) { const h = world(f, 'h1'); h.y += .15; wedge(h, .95 * (t < .55 ? 1 : 1 - inout((t - .55) / .28)), 1); if (!paused) { const a = clock * 14; spark(V3(f.P.x + Math.cos(a) * 1.2, f.P.y + (t - .3) * 6, f.P.z + Math.sin(a) * 1.2), V3(0, 1, 0), '#7cf25a', .5, .5, 0) } }
      if (e.boo && t > .1 && t < HIT) { const q = (t - .1) / (HIT - .1); for (let k = 0; k < 5; k++) wedge(V3(lerp(f.P.x + (k - 2) * 2.4, f.P.x, q), lerp(2, f.P.y + 2.4, q) + Math.sin(q * Math.PI) * 2.2, lerp(-9, f.P.z, q)), .8, clock * 12 + k) }
    }
  }
  function kiAttacks(dt) {
    hideBeams(); let storm = 0
    if (phase === 'beat') for (const s of SIDES) {
      const f = F[s], e = f.ev, o = F[other(s)], { beamU, beam, beamCore, beamOut, beamHead, ball } = BEAM[s]; if (!e) continue; const ahead = V3(Math.cos(f.yaw), 0, -Math.sin(f.yaw)), hands = world(f, 'h1').lerp(world(f, 'h2'), e.move === 'fondue' ? .5 : 0).addScaledVector(ahead, .25), aim = V3(o.P.x, o.P.y + 2, o.P.z), lands = TOUCH.includes(e.result)
      if (e.move === 'cheese_throw') { // A volley of five shots on spreading arcs that close in on the target.
        if (t < .26) { ball.visible = true; ball.position.copy(hands); ball.scale.setScalar(.12 + t * 1.6 + Math.sin(clock * 50) * .03); storm = Math.max(storm, t) }
        for (let k = 0; k < 5; k++) {
          const t0 = .2 + k * .045, q = (t - t0) / (HIT - .2); if (q <= 0) continue; const start = V3(f.con.x, f.con.y + 2, f.con.z).addScaledVector(ahead, .9), end = lands ? aim : V3(f.con.x + f.face * 17, .3, f.con.z + (k - 2) * .7), back = e.result === 'parried' && q > 1; if (q > 1 && !back || q > 1.9 || e.result === 'stuffed') { if (q <= 1.25) cue('x' + s + k, t0 + HIT - .2, () => { if (e.result === 'stuffed') return; burst(end, 16, [GOLD, '#ff9f1c'], 7); orb(end, '#ff9f1c', 1.2, .25); if (!lands) { debris(end, 6, 6); crater(end.x, .9, end.z) } sound.play('tap') }); continue }
          const u = back ? 2 - q - .0 : q, p = start.clone().lerp(back ? aim : end, cl(u)), a = (k - 2) * .9; p.z += Math.sin(cl(u) * Math.PI) * a * 1.3; p.y += Math.sin(cl(u) * Math.PI) * (1.1 - Math.abs(k - 2) * .45); wedge(p, 1.15, clock * 22 + k); if (!paused) for (let i = 0; i < 2; i++) spark(p, V3(rnd(1, -1), rnd(1, -1), rnd(1, -1)), i ? GOLD : '#ff9f1c', .55, .35, 0)
        }
      }
      if (e.move === 'fondue') {
        const stuffed = e.result === 'stuffed'
        if (t < HIT) { const k = t / HIT; storm = Math.max(storm, ease(k * 1.4)); ball.visible = true; ball.position.copy(hands); ball.scale.setScalar(.08 + k * k * .75 + Math.sin(clock * 60) * .04); flashLight.position.copy(hands); flashLight.position.z += 2.6; flashLight.color.set(GOLD); flashLight.intensity = Math.max(flashLight.intensity, k * 26); shake = Math.max(shake, calm ? 0 : k * .13); if (!paused) for (let i = 0; i < 3; i++) { const a = rnd(TAU), d = rnd(3.4, 1.5), q = V3(hands.x + Math.cos(a) * d, hands.y + Math.sin(a) * d, hands.z + rnd(1, -1)); spark(q, hands.clone().sub(q).multiplyScalar(3.2), GOLD, .26, .3, 0, 0) } if (Math.random() < .3) bolt(hands, .8 * k) }
        else if (t < .86 && !stuffed) {
          const q = (t - HIT) / .44, end = clash() && q < .62 ? hands.clone().lerp(world(o, 'h1'), .5 + Math.sin(clock * 9) * .04) : lands ? aim : hands.clone().addScaledVector(V3(f.face, 0, 0), TILE * 7), d = end.clone().sub(hands), w = Math.sin(cl(q * 1.15 + .12) * Math.PI) ** .5 * .72 * (1 + Math.sin(clock * 55) * .07) * (1 + f.power * .05), len = d.length() * ease(q * 9); storm = 1 - ease((q - .7) / .3); d.normalize()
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
    SIDES.forEach(s => { const f = F[s], won = !w || w === s, x = w ? won ? 6 : 8.7 : s === 'a' ? 4.9 : 7.1; f.P.set(X(x), 0, 0); f.yaw = won && w ? -.35 : w ? Math.PI : s === 'a' ? 0 : Math.PI; f.planted = true; f.reach = f.limp = 0; f.lay = null; f.zone.visible = f.shield.visible = false; f.g.visible = true; f.sup = lerp(f.sup, won ? 1 : 0, cl(dt * 4)); const p = (won ? S.win : S.sad).slice(); if (won && !w) p[4] = 150; p[1] += Math.sin(clock * 5) * 2; chase(f, [...p, 0], 7, dt); build(f, dt); dress(s, dt, won ? .95 : .05, 0); if (!won && t > land) wedge(V3(X(x) - 1.3, .25, .5), .6, .4) })
    if (t > land && !boomed) { boomed = true; const p = V3(0, 6, 0); burst(p, 280, [GOLD, '#ff9f1c', '#fff'], 20, { life: 1.8 }); orb(p, GOLD, 10, 1); ring(p, '#fff', 14, { life: 1 }); ring(p, GOLD, 18, { flat: true, life: 1.2 }); debris(V3(), 50, 11); if (!calm) { shake = 1.1; flash = .9 } cheer = 3; sound.play('impact', { move: 'fondue', h: 1, side: 'a' }); sound.play('win'); sound.play('cheer') }
    if (t > land && !calm && !paused && Math.random() < dt * 40) spark(V3(rnd(12, -12), 11, rnd(3, -5)), V3(rnd(1, -1), -2, 0), [GOLD, '#ff9f1c', (F[w || 'a']).color][Math.random() * 3 | 0], .4, 4, -.6, .3)
    if (t > land) cheer = Math.max(cheer, .8)
    line(t < land ? '' : w ? F[w].name : 'Cheese shared', t < land ? '' : (w ? 'wins THE BIG CHEESE' : 'Half a wheel each') + ` · ${M.a.cheese} : ${M.b.cheese} · ${M.reason}`)
  }
  function view(dt) {
    const asp = camera.aspect, half = Math.tan(camera.fov * Math.PI / 360), a = F.a.P, b = F.b.P, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, up = Math.max(a.y, b.y), gap = Math.hypot(a.x - b.x, a.z - b.z), depth = Math.abs(a.z - b.z); let ang = Math.sin(clock * .23) * .22, dist, high = 3, k = 3.2
    dist = Math.max(9.4 + up * 1.7, (gap + 7) / (2 * half * asp)); wantL.set(mx, 2.05 + up * .42, mz)
    if (phase === 'intro') { k = 5; const s = t < 1.35 ? 'a' : t < 2.7 ? 'b' : null; if (s) { const f = F[s]; if (!cued['i' + s]) { cued['i' + s] = 1; camP.set(f.P.x + f.face * 5.2, 1.2, 4.6); camL.set(f.P.x, 2.4, 0) } wantP.set(f.P.x + f.face * 4, 1.9, 5.2 * Math.max(1, 1.1 / asp)); wantL.set(f.P.x + f.face * .4, 1.7, 0); return go(dt, 1.2) } if (!cued.wide) { cued.wide = 1; camP.set(mx + 7, 7, dist * .9) } }
    else if (phase === 'beat' || phase === 'route') {
      const both = clash(), fo = SIDES.find(s => F[s].ev?.move === 'fondue')
      if (both) { high = 1.5; dist *= t < HIT ? .82 : 1; ang = Math.sin(t * 3) * .3; k = 4 }
      else if (shot === 9 && fo) { const f = F[fo]; if (t < HIT - .03) { if (!cued.fc) { cued.fc = 1; camP.set(f.P.x + f.face * 4.4, f.P.y + .9, f.P.z + 3.6) } wantP.set(f.P.x + f.face * 3, f.P.y + 1.6, f.P.z + 4 * Math.max(1, 1.2 / asp)); wantL.set(f.P.x + f.face * .2, f.P.y + 1.9, f.P.z); return go(dt, 2) } if (!cued.fw) { cued.fw = 1; camP.set(f.P.x - f.face * 5, 3.6 + up, f.P.z + dist * .75) } ang = -f.face * .42; k = 2.4 }
      else { ang += [0, .34, -.34, .16, -.16][shot] ?? 0; /* shot 9 is the beam: it has no angle once the beam is over */ if (shot > 2) high = 1.4; if (depth > 1) { high = 5.2; ang = Math.sign(ang || 1) * .5 } if (up > 1.5) high = 1.6; if (phase === 'beat' && hitDone && Math.max(F.a.ev?.dmg || 0, F.b.ev?.dmg || 0) >= 18) { dist *= .84; k = 6 } }
      if (M.rounds[ri].ko && bi === M.rounds[ri].beats.length - 1 && hitDone && phase === 'beat') { ang += (t - HIT) * 1.1; high = 1.5; dist *= .9 }
    } else if (phase === 'outro') { const w = M.rounds[ri].winner; if (w) { wantL.x = lerp(mx, F[w].P.x, .55); dist = Math.max(8.6, dist * .84); high = 1.5; ang = F[w].face * .3 + t * .05 } }
    else if (phase === 'end') { dist = Math.max(15, 6.2 / (half * asp)); high = 2.4; ang = Math.sin(clock * .2) * .3; wantL.set(M.winner ? .8 : 0, 4.2, 0); k = 1.6 }
    else { ang = Math.sin(clock * .12) * .6; dist = 17; high = 4.5; k = 1; wantL.set(0, 2.6, 0) }
    wantP.set(wantL.x + Math.sin(ang) * dist, high + (phase === 'beat' || phase === 'route' ? up * .35 : 0), wantL.z + Math.cos(ang) * dist); go(dt, k)
  }
  function go(dt, k) { const q = cl(1 - Math.exp(-k * dt)); camP.lerp(wantP, q); camL.lerp(wantL, cl(1 - Math.exp(-k * 1.5 * dt))); kickV.addScaledVector(kickP, -260 * dt).multiplyScalar(Math.exp(-13 * dt)); kickP.addScaledVector(kickV, dt).clampLength(0, 1.6); camera.position.copy(camP).add(kickP); camera.fov = 38 - punch * 5; camera.updateProjectionMatrix(); if (shake > .01) camera.position.add(V3(rnd(shake, -shake) * .5, rnd(shake, -shake) * .4, 0)); camera.lookAt(ik1.copy(camL).addScaledVector(kickP, 1.25)); if (shake > .01) camera.rotation.z += rnd(shake, -shake) * .025; camera.updateMatrixWorld() }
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
    for (const s of SIDES) for (const g of F[s].ghosts) { g.m.visible = g.l > 0; if (g.l > 0) { g.l -= dt; g.m.material.opacity = cl(g.l / g.life) * .7 } }
    seats.forEach((q, i) => { const y = q.y + Math.abs(Math.sin(clock * (5 + q.k * 4) + q.k * 9)) * (.06 + cl(cheer, 0, 1.4) * .5);[[0, 0], [-.32, .42], [.32, .42]].forEach(([dx, dy], k) => crowd[k].setMatrixAt(i, M4.makeTranslation(q.x + dx, y + dy, q.z))) }); crowd.forEach(m => m.instanceMatrix.needsUpdate = true)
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
      for (const s of SIDES) { const f = F[s]; $('hp' + s).style.width = f.hp + '%'; $('hq' + s).style.width = f.hp + '%'; $('v' + s).textContent = f.hp; $('ki' + s).style.setProperty('--n', f.st * 10 + '%'); const pw = $('pw' + s); { const h = f.rich ? `<span data-t="f:my_stamina">${icon('stamina')}${f.st}</span><span data-t="f:my_power">${icon('power')}${f.power + 1}k</span>` : ''; if (pw.dataset.h !== h) { pw.dataset.h = h; pw.innerHTML = h } } pw.classList.toggle('max', f.limit || f.power >= 7); const w = $('w' + s), n = String(c[s]); if (w.dataset.n !== n) { w.dataset.n = n; w.textContent = n < 1 ? '' : n <= 6 ? '🧀'.repeat(n) : `🧀×${n}`; w.setAttribute('aria-label', `${n} wedges`) }
        const l = $('m' + s), name = phase === 'beat' && f.ev ? NAMES[f.ev.move] ?? '' : ''; if (l.textContent !== name) l.textContent = name; if (name) place(l, V3(f.P.x, f.P.y - .35, f.P.z + .5), -50); const b = bubbles.find(q => q.s === s), u = $('u' + s), on = phase === 'intro' && b && (s === 'a' ? t < 1.35 : t >= 1.35 && t < 2.7); u.hidden = !on; if (on) { if (u.textContent !== b.text) u.textContent = b.text; place(u, V3(f.P.x + f.face * 1.6, 3.5, 0), -50) } }
      const la = $('ma'), lb = $('mb'); if (la.textContent && lb.textContent) { const p = la.getBoundingClientRect(), q = lb.getBoundingClientRect(), left = p.left <= q.left, over = (left ? p.right - q.left : q.right - p.left) + 10; if (over > 0 && Math.abs(p.top - q.top) < p.height) { la.style.transform = `translateX(${(left ? -over : over) / 2}px) ` + la.style.transform; lb.style.transform = `translateX(${(left ? over : -over) / 2}px) ` + lb.style.transform } }
      $('rn').textContent = 'ROUND ' + r.round; stage.classList.toggle('hot', heat() > 1); $('bt').textContent = fighting ? bi > 15 ? `overtime ${bi - 15} / 4 · ×${heat()}` : heat() > 1 ? `beat ${bi + 1} / 16 · ×${heat()}` : `beat ${bi + 1} / 16` : SCENES[ri % 6].name; $('bt').dataset.t = fighting ? bi > 15 ? 'overtime' : heat() > 1 ? 'meltdown' : 'beat' : 'round'; $('pr').textContent = `${r.prize} wedge${r.prize > 1 ? 's' : ''} at stake`
      if (phase === 'intro') { const s = t < 1.35 ? 'a' : 'b'; line(t < 2.7 ? F[s].name : 'FIGHT!'); put('deal', t < 2.7 ? r.decks[s].map((c, i) => [c, i]).filter(([c]) => c.round === r.round).map(([c, i]) => card(c, i, 'dealt')).join('') || '<p>passes: no new cards</p>' : ''); $('deal').dataset.s = s } else if (phase === 'outro') { const n = r.prize + r.bonus; if (!r.ko && t < 1.5) line('TIME!', `${r.hp[0]} HP against ${r.hp[1]} HP`); else line(r.winner ? `${F[r.winner].name} takes the round` : 'Draw', r.winner ? `${r.ko ? '' : `${Math.max(...r.hp)} to ${Math.min(...r.hp)} HP · `}+${n} cheese wedge${n > 1 ? 's' : ''}${r.bonus ? ' (K.O. bonus)' : ''}` : ri === 5 ? 'Nobody gets the wedges' : 'Wedges carry over') }
    } else if (phase === 'missing') line('No such fight', 'This match does not exist.'); else if (!M) { if (renderer) line('Loading', 'Warming up the fondue') }
    else if (phase === 'wait') M.b ? line(`Round ${M.round}: decks are cooking`, SIDES.map(s => `${M[s].name}: ${M[s].ready ? 'locked in' : 'choosing cards'}`).join(' · ')) : line('Waiting for a rival', `${M.a.name} is warming up`)
    if (phase !== 'intro') put('deal', ''); if (!show) for (const s of SIDES) { $('u' + s).hidden = true; $('m' + s).textContent = '' }
    const z = cl(stage.clientWidth / 1100, .46, 1.1), W = stage.clientWidth, H = stage.clientHeight, roof = $('hud').hidden ? 10 : $('hud').offsetHeight + 4, taken = []; for (const p of pops) {
      const k = p.l / p.life, grow = 1 + cl(k - .84) * 5; p.el.style.fontSize = p.size * z + 'px'; p.el.style.opacity = cl(k * 3); const w = p.el.offsetWidth * grow, h = p.el.offsetHeight * grow; pv.copy(p.p).project(camera)
      const x = cl((pv.x * .5 + .5) * W, w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4)); let y = cl((-pv.y * .5 + .5) * H, roof + h / 2, H - 26)
      for (const q of [...taken, ...taken, ...taken]) if (Math.abs(x - q.x) < (w + q.w) / 2 && Math.abs(y - q.y) < (h + q.h) / 2) y = q.y + (h + q.h) / 2 + 2
      taken.push({ x, y, w, h }); p.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${p.rot}deg) scale(${grow})`
    }
  }
  const pv = V3(); function place(el, p, off) { pv.copy(p).project(camera); const w = stage.clientWidth, h = stage.clientHeight, half = el.offsetWidth / 2 + 4; el.style.transform = `translate(${cl((pv.x * .5 + .5) * w, half, Math.max(half, w - half))}px,${cl((-pv.y * .5 + .5) * h, h * .2, h - 34 - ($('cap').offsetHeight || 0))}px) translate(${off}%,-50%)` }
  function step(dt) {
    clock += dt; clockU.value = clock; const real = dt; if (stop > 0) { stop -= dt; dt *= .06 }
    if (phase === 'intro' || phase === 'route' || phase === 'beat' || phase === 'outro' || phase === 'end') t += dt * (phase === 'beat' ? slow / dur : 1); const stay = phase === 'outro' && !M.rounds[ri].ko ? 5 : 3.6, end = phase === 'beat' ? 1 : phase === 'outro' ? stay + .01 : 0; held = turns && !skip && end > 0 && t >= end; if (held) t = end - .001 // Turn by turn: hold the last pose until the viewer asks for more.
    if (phase === 'beat' && slow < 1 && hitDone) slow = Math.min(1, slow + dt * .5)
    if (phase === 'intro') { cue('deal1', .05, () => sound.play('deal')); cue('deal2', 1.35, () => sound.play('deal')); cue('fight', 2.7, () => { sound.play('fight'); punch = calm ? 0 : .8 }); if (t > 3.4) { line(''); next() } }
    else if (phase === 'route') { if (travelSpark()) fight() }
    else if (phase === 'beat') { if (!hitDone && t >= HIT) impact(); if (nets && t > .74 && !cued.near && M.rounds[ri].beats[bi + 1]) { cued.near = 1; for (const s of SIDES) if (!M.rounds[ri].beats[bi][s].stunned) { const c = could(s, bi + 1); say(s, 'Next: ' + c.text); nets[s].forEach(n => n.paint({ start: c.start && 'near', near: c.near, now: c.from })) } } if (t >= 1) { for (const s of SIDES) F[s].P.copy(F[s].to); next() } }
    else if (phase === 'outro' && t > stay) { if (ri + 1 < M.rounds.length) begin(ri + 1); else if (M.status === 'done') ending(); else { phase = 'wait'; ri++; mark(); sound.music(0) } }
    timers.forEach(q => q.l -= dt); const due = timers.filter(q => q.l <= 0); timers = timers.filter(q => q.l > 0); due.forEach(q => q.fn())
    wn = 0; boltN = 0; wedges.forEach(w => w.visible = false)
    if (phase === 'end') finale(dt); else { fighters(dt); kiAttacks(dt) }
    const a = bolts.geometry.attributes.position; bolts.geometry.setDrawRange(0, boltN); a.needsUpdate = true; bolts.visible = boltN > 0
    simulate(dt); view(real)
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
    const p = paused; __arena.route(r, b, .02); if (p) seek(r, b, .47)
  }
  const back = () => { if (phase === 'end') return goTo(M.rounds.length - 1, 99); goTo(ri, phase === 'outro' ? M.rounds[ri].beats.length - 1 : phase === 'intro' ? -1 : t > .75 && phase === 'beat' ? bi : bi - 1) }
  const ahead = () => { if (turns && !paused && phase !== 'end' && phase !== 'intro') return nextTurn(); if (phase === 'end') return; goTo(ri, phase === 'intro' ? 0 : phase === 'outro' ? 99 : bi + 1) }
  const flashIcon = v => { const el = $('blink'); el.innerHTML = icon(v ? 'pause' : 'play'); el.className = ''; void el.offsetWidth; el.className = 'go' }
  const toggle = () => { if (held) return nextTurn(); pause(!paused); flashIcon(paused) }
  $('pp').onclick = toggle; $('pv').onclick = back; $('nx').onclick = ahead; $('cv').onclick = toggle
  $('spd').onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.v) }; $('tbt').onclick = () => setTurns(!turns)
  setSpeed(SPEEDS.includes(+keep('pace')) ? +keep('pace') : 1); setTurns(keep('turns') === '1')
  $('log').onclick = e => { const b = e.target.closest('button[data-b]'); if (b) goTo(ri, +b.dataset.b) }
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
    if (b) for (const s of SIDES) { const f = F[s], q = beats[b - 1][s]; reset(s, q.x); Object.assign(f, { hp: q.hp, st: q.st, power: q.power ?? 0, z: q.z || 0, fly: !!q.air, stunned: q.stunned, limit: beats.slice(0, b).some(k => k[s].limit) }); f.P.set(X(q.x), q.air ? FLY : 0, (q.z || 0) * LZ); f.q = [...(q.stunned ? S.down : q.air ? S.hover : S.idle), 0]; if (q.stunned) f.lay = 0 }
    bi = b - 1; next(); if (phase === 'route') { t = 99; travelSpark(); fight() } view(1); let n = 0; while (t < to && bi === b && n++ < 600) step(1 / 60); sound.hush = false; hud(); draw()
  }
  window.__arena = { route: (r, b, sec) => { seek(r, b, .01); bi = b - 1; next(); while (phase === 'route' && t < sec) step(1 / 60); hud(); draw() }, seek, pause, step, draw, joints: s => { const o = {}; for (const k in F[s].j) o[k] = world(F[s], k).toArray(); return o }, state: () => ({ camera: camera.position.toArray(), held, speed, turns, phase, ri, bi, t, quality, bloom: bloom?.enabled, beats: M?.rounds[ri]?.beats.length }), info: () => renderer?.info.render }
  setScene(0); resize(); poll(); requestAnimationFrame(frame)
}
