// The 3D fight. The engine on the server decides everything; this file only replays its beats.
const V = new URL(import.meta.url).search
const T3 = await import('./vendor/three.js' + V), { createSound } = await import('./sound.js' + V)
const $ = s => document.getElementById(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = t => t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) ** 3, rnd = (a = 1, b = 0) => b + Math.random() * (a - b)
const V3 = (x = 0, y = 0, z = 0) => new T3.Vector3(x, y, z), hot = (c, k) => new T3.Color(c).multiplyScalar(k)
const TILE = 1.6, X = t => (t - 6) * TILE, U = .0188, HIT = .42, SIDES = ['a', 'b'], other = s => s === 'a' ? 'b' : 'a'
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const GOLD = '#ffd23f', MELEE = ['jab', 'kick', 'jump_kick', 'uppercut', 'sweep', 'grab'], TOUCH = ['hit', 'blocked', 'parried']
const NAMES = { jab: 'JAB', kick: 'KICK', jump_kick: 'SKY KICK', uppercut: 'RISING UPPERCUT', sweep: 'SWEEP', grab: 'GRAB', cheese_throw: 'KI CHEESE', fondue: 'FON-DUE-HAAA!', block: 'BLOCK', parry: 'PARRY', dodge: 'VANISH', dash: 'DASH', retreat: 'RETREAT', rest: 'CHARGE KI', nibble: 'MAGIC CHEESE', idle: '', stunned: 'STUNNED' }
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
  idle: [10, -8, 48, 78, 12, 105, 34, -34, -30, -20], hurt: [-32, 6, -40, -30, -75, -20, 34, -10, -12, -45], fly: [-62, 40, -60, -20, -95, -10, 40, -20, 5, -50], down: [-84, -62, -70, -10, -110, -10, -75, -12, -95, -14],
  jab: [22, -4, 92, 0, -20, 110, 44, -34, -40, -6], jab0: [-6, -6, 10, 130, 30, 95, 26, -28, -26, -20],
  kick: [-26, 4, 35, 60, -50, 40, 98, 0, -6, -6], kick0: [6, 0, 45, 80, 20, 90, 50, -95, -10, -10],
  jump_kick: [-34, 105, 40, 40, -70, 20, 92, 0, 20, -110], jump_kick0: [26, 60, -40, 20, -60, 20, 70, -110, 20, -90],
  uppercut: [-14, 62, 172, 6, -40, 50, 40, -60, -20, -10], uppercut0: [40, -36, -30, 60, 10, 90, 62, -84, -20, -62],
  sweep: [-38, -52, -50, 0, -100, 0, 86, 0, 60, -120], sweep0: [20, -40, 40, 60, -20, 60, 40, -90, 10, -90],
  grab: [28, -4, 96, -6, 84, -4, 44, -34, -36, -4], grab0: [4, -8, 20, 90, 10, 95, 24, -34, -22, -22],
  cheese_throw: [26, -6, 90, 0, -60, 30, 44, -34, -38, -4], cheese_throw0: [-22, -4, -120, -50, 50, 50, 16, -16, -30, -14],
  fondue: [20, -20, 92, -2, 86, 0, 52, -50, -42, -8], fondue0: [16, -26, -48, 70, -62, 84, 54, -62, -36, -26],
  block: [-4, -16, 66, 104, 54, 110, 34, -42, -30, -24], parry: [12, -6, 112, 58, -46, 40, 40, -34, -34, -8], dodge: [-34, -10, 20, 60, 0, 70, 50, -40, -10, -60],
  dash: [48, 12, -70, 20, -95, 10, 64, -84, -40, -30], retreat: [-22, 14, 60, 80, 30, 90, -20, -40, 40, -50],
  rest: [-8, -18, 34, 92, -52, 74, 40, -44, -40, -14], nibble: [4, -4, 112, 118, 20, 60, 16, -18, -16, -14], win: [-6, 4, 172, 4, -30, 60, 22, -8, -22, -8], sad: [36, -26, 8, 4, 2, 4, 34, -60, -14, -46], face: [4, -4, 30, 96, 44, 84, 26, -14, -26, -10]
}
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
    scene.add(g); return g
  }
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
  function orb(p, color, size, life = .45) { const r = orbs.next(); Object.assign(r, { l: life, life, size }); r.m.position.copy(p); r.m.material.uniforms.c.value.copy(hot(color, 1.6)) }
  const RN = 90, rocks = new T3.InstancedMesh(rockGeo, toon('#fff'), RN), rk = Array.from({ length: RN }, () => ({ l: 0 })); let ri2 = 0; rocks.castShadow = true; rocks.frustumCulled = false; scene.add(rocks)
  function debris(p, n, pow = 7) { if (calm) n = Math.min(n, 5); for (let i = 0; i < n; i++) Object.assign(rk[ri2++ % RN], { x: p.x + rnd(.6, -.6), y: Math.max(.1, p.y), z: p.z + rnd(.6, -.6), vx: rnd(pow, -pow) * .7, vy: rnd(pow * 1.3, pow * .4), vz: rnd(pow, -pow) * .6, s: rnd(.26, .06), l: rnd(2.2, 1), a: rnd(6), float: false }) }
  function levitate(x) { Object.assign(rk[ri2++ % RN], { x: x + rnd(2.4, -2.4), y: 0, z: rnd(1.6, -1.6), vx: 0, vy: rnd(2.2, .8), vz: 0, s: rnd(.16, .05), l: 1, a: rnd(6), float: true }) }
  const craters = pool(10, () => new T3.Mesh(new T3.CircleGeometry(1, 11), new T3.MeshBasicMaterial({ color: '#0b0610', transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })))
  function crater(x, r) { const c = craters.next(); c.m.visible = true; c.m.rotation.set(-Math.PI / 2, 0, rnd(6)); c.m.position.set(x, .02, rnd(.2, -.2)); c.m.scale.set(r, r * .6, 1) }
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
  const capsule = (r, l) => new T3.CapsuleGeometry(r, l, 4, 10), UP = V3(0, 1, 0), F = { a: {}, b: {} }
  for (const s of SIDES) {
    const f = F[s], g = f.g = new T3.Group(); f.face = s === 'a' ? 1 : -1; scene.add(g)
    f.skin = toon('#fff'); f.gi = toon('#fff'); f.hairM = toon('#15101f', { emissive: '#000' }); f.white = toon('#f6efe0')
    const part = (geo, mat, grow = 1.0) => { const m = new T3.Mesh(geo, mat), o = new T3.Mesh(geo, INK); m.castShadow = true; geo.computeBoundingSphere(); const k = geo.boundingSphere.radius; o.scale.setScalar(1 + .05 / Math.max(.18, k) * grow); m.add(o); g.add(m); return m }
    const bone = (a, b, len, r, mat) => ({ a, b, m: part(capsule(r, len * U), mat, .9) })
    f.bones = [bone('hip', 'neck', 58, .185, f.gi), bone('sh1', 'e1', 33, .1, f.skin), bone('e1', 'h1', 31, .092, f.skin), bone('sh2', 'e2', 33, .1, f.skin), bone('e2', 'h2', 31, .092, f.skin), bone('hp1', 'k1', 41, .12, f.gi), bone('k1', 'f1', 40, .105, f.gi), bone('hp2', 'k2', 41, .12, f.gi), bone('k2', 'f2', 40, .105, f.gi)]
    f.balls = [['h1', .15, f.white], ['h2', .15, f.white], ['f1', .165, f.white], ['f2', .165, f.white]].map(([j, r, m]) => ({ j, m: part(new T3.SphereGeometry(r, 14, 10), m) }))
    f.head = new T3.Group(); g.add(f.head)
    const skull = part(new T3.SphereGeometry(.37, 22, 16), f.skin); g.remove(skull); f.head.add(skull)
    f.eyes = [-1, 1].map(z => { const e = new T3.Mesh(new T3.SphereGeometry(.085, 10, 8), new T3.MeshBasicMaterial({ color: '#0c0714' })); e.scale.set(.5, 1, .8); e.position.set(.33, .04, z * .14); const b = new T3.Mesh(new T3.BoxGeometry(.05, .05, .2), INK.clone()); b.material.side = T3.FrontSide; b.position.set(.35, .15, z * .15); b.rotation.x = z * .5; f.head.add(e, b); return e })
    const band = new T3.Mesh(new T3.TorusGeometry(.355, .05, 8, 24), f.white); band.rotation.x = Math.PI / 2; band.position.y = .15; f.head.add(band)
    f.hair = new T3.Group(); f.head.add(f.hair)
    // Fighter a has a wild mane, fighter b a tall flame. Both shoot up in the golden form.
    const spikes = s === 'a' ? [[0, .95, 0], [.5, .8, .2], [.4, .8, -.25], [-.5, .9, .3], [-.55, .9, -.3], [-1, .8, 0], [-1.35, .7, .25], [-1.35, .7, -.25], [-.1, .85, .5], [-.1, .85, -.5]] : [[.15, 1.25, 0], [-.2, 1.35, .12], [-.2, 1.35, -.12], [.35, 1, .2], [.35, 1, -.2], [-.55, 1.1, 0], [-.4, .9, .35], [-.4, .9, -.35]]
    f.spikes = spikes.map(([lean, len, side]) => { const geo = new T3.ConeGeometry(.17, len * .8, 7); geo.translate(0, len * .4 + .22, 0); const h = new T3.Mesh(geo, f.hairM), o = new T3.Mesh(geo, INK); o.scale.set(1.16, 1.04, 1.16); h.add(o); h.castShadow = true; h.rotation.set(side * 1.2, 0, -lean); h.userData = { lean, side }; f.hair.add(h); return h })
    f.tail = Array.from({ length: 2 }, () => { const geo = new T3.PlaneGeometry(1, .13, 8, 1); geo.translate(-.5, 0, 0); const m = new T3.Mesh(geo, toon('#fff', { side: T3.DoubleSide })); m.position.set(-.34, .13, 0); f.head.add(m); return m })
    f.belt = new T3.Mesh(new T3.CylinderGeometry(.215, .215, .13, 14), f.white); g.add(f.belt)
    f.auraU = { t: clockU, c: { value: new T3.Color() }, a: { value: 0 }, seed: { value: s === 'a' ? 0 : 9 } }
    f.aura = new T3.Mesh(new T3.PlaneGeometry(4.6, 6.6), new T3.ShaderMaterial({ uniforms: f.auraU, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, vertexShader: VUV, fragmentShader: `varying vec2 vUv;uniform float t,a,seed;uniform vec3 c;${NOISE}
      void main(){vec2 p=(vUv-vec2(.5,.36))*vec2(2.,2.3);float w=fbm(vec2(p.x*3.4+seed,p.y*2.2-t*4.2));p.x+=(w-.47)*(.35+max(0.,p.y)*.75);
      float r=length(vec2(p.x*(1.25+max(0.,p.y)*.9),p.y*(p.y<0.?1.6:.62)));float o=smoothstep(.98,.5,r),i=smoothstep(.12,.72,r);
      float streak=.55+.75*fbm(vec2(p.x*9.+seed,p.y*1.6-t*7.));float v=o*(.05+i*streak)*a;gl_FragColor=vec4(c*v*1.05,v);}` })); f.aura.renderOrder = -1; scene.add(f.aura)
    f.shield = new T3.Mesh(new T3.IcosahedronGeometry(1.75, 2), new T3.MeshBasicMaterial({ color: hot('#7fd4ff', 1.4), wireframe: true, transparent: true, opacity: 0, blending: T3.AdditiveBlending, depthWrite: false })); scene.add(f.shield)
    f.ghosts = Array.from({ length: 5 }, () => { const m = new T3.LineSegments(new T3.BufferGeometry().setAttribute('position', new T3.BufferAttribute(new Float32Array(54), 3)), new T3.LineBasicMaterial({ transparent: true, blending: T3.AdditiveBlending, depthWrite: false, fog: false })); m.frustumCulled = false; scene.add(m); return { m, l: 0 } })
    Object.assign(f, { hp: 100, st: 4, sup: 0, power: 0, x: s === 'a' ? 4 : 8, px: s === 'a' ? 4 : 8, draw: s === 'a' ? 4 : 8, air: 0, j: null })
  }
  function paint(s, color) { const f = F[s]; if (f.color === color) return; f.color = color; f.skin.color.set(color).lerp(new T3.Color('#ffffff'), .25); f.skin.emissive.set(color).multiplyScalar(.22); f.gi.color.set(color).multiplyScalar(.62); f.gi.emissive.set(color).multiplyScalar(.1); f.tail.forEach(t => t.material.color.set(color)); stage.style.setProperty('--' + s, color) }
  // Two fighters may pick nearly the same colour. Then b gets the opposite hue, in the arena only.
  function apart(a, b) { const x = {}, y = {}, c = new T3.Color(b); new T3.Color(a).getHSL(x); c.getHSL(y); const d = Math.abs(x.h - y.h); return Math.min(d, 1 - d) < .14 ? '#' + c.setHSL((x.h + .5) % 1, Math.max(.75, y.s), cl(y.l, .5, .65)).getHexString() : b }
  function joints(p, face) {
    const R = Math.PI / 180, v = (o, a, l) => [o[0] + Math.sin(a * R) * l, o[1] + Math.cos(a * R) * l], solve = lift => { const hip = [0, 78 + lift], neck = v(hip, p[0], 62), d = (o, a, l) => v(o, 180 - a, l), sh = v(neck, 180 + p[0], 9), e1 = d(sh, p[2], 33), h1 = d(e1, p[2] + p[3], 31), e2 = d(sh, p[4], 33), h2 = d(e2, p[4] + p[5], 31), k1 = d(hip, p[6], 41), f1 = d(k1, p[6] + p[7], 40), k2 = d(hip, p[8], 41), f2 = d(k2, p[8] + p[9], 40); return { hip, neck, head: v(neck, p[0] * .7, 24), sh1: sh, sh2: sh, e1, h1, e2, h2, hp1: hip, hp2: hip, k1, f1, k2, f2 } }
    let j = solve(p[1]); const low = Math.min(...Object.values(j).map(q => q[1])) - 8; if (low < 0) j = solve(p[1] - low)
    const Z = { e1: .27, h1: .2, sh1: .21, e2: -.27, h2: -.2, sh2: -.21, hp1: .1, k1: .17, f1: .16, hp2: -.1, k2: -.17, f2: -.16 }, o = {}
    for (const k in j) o[k] = V3(j[k][0] * U * face, j[k][1] * U, (Z[k] || 0) * face)
    return o
  }
  const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), dir = V3()
  function poseBody(f, p, x, y) {
    const j = f.j = joints(p, f.face); f.g.position.set(X(x), y, 0)
    for (const b of f.bones) { b.m.position.copy(j[b.a]).add(j[b.b]).multiplyScalar(.5); b.m.quaternion.setFromUnitVectors(UP, dir.copy(j[b.b]).sub(j[b.a]).normalize()) }
    f.balls.forEach(b => b.m.position.copy(j[b.j])); f.head.position.copy(j.head); f.head.rotation.set(0, f.face > 0 ? -.25 : Math.PI + .25, -p[0] * Math.PI / 180 * .55)
    f.belt.position.copy(j.hip).lerp(j.neck, .1); f.belt.quaternion.copy(f.bones[0].m.quaternion)
    const up = f.sup; f.spikes.forEach((h, i) => { h.rotation.z = -h.userData.lean * (1 - up * .55) + Math.sin(clock * (7 + up * 12) + i) * (.04 + up * .05); h.scale.set(1 + up * .15, 1 + up * .45, 1 + up * .15) })
    f.tail.forEach((t, i) => { const a = t.geometry.attributes.position; for (let k = 0; k < a.count; k++) { const q = -a.getX(k); a.setZ(k, Math.sin(clock * 11 - q * 7 + i) * .16 * q); a.setY(k, (k < 9 ? .065 : -.065) - q * (.25 + i * .3) + Math.sin(clock * 8 - q * 5 + i * 2) * .12 * q) } a.needsUpdate = true })
    f.hairM.color.set('#1b1426').lerp(new T3.Color('#ffd21a'), up); f.hairM.emissive.set('#ffb000').multiplyScalar(up * .9); f.eyes.forEach(e => e.material.color.set('#0c0714').lerp(hot('#3affd0', 1.6), up))
  }
  function ghost(f, life = .4) { if (calm || !f.j) return; const g = f.ghosts[f.gn = ((f.gn || 0) + 1) % 5]; g.l = g.life = life; const a = g.m.geometry.attributes.position; f.bones.forEach((b, i) => { a.setXYZ(i * 2, ...f.j[b.a].toArray()); a.setXYZ(i * 2 + 1, ...f.j[b.b].toArray()) }); a.needsUpdate = true; g.m.position.copy(f.g.position); g.m.material.color.copy(hot(f.color || '#fff', 2.5)) }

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

  /* ---------- playback ---------- */
  let M = null, ri = 0, bi = -1, t = 0, dur = 1.2, phase = 'wait', speed = 1, paused = false, last = 0, clock = 0, stop = 0, slow = 1, hitDone = false, cued = {}, tips = {}, shot = 0, boomed = false
  let shake = 0, flash = 0, inv = 0, punch = 0, dark = 0, lines = 0, cheer = 0, bubbles = [], pops = [], timers = []
  const camP = V3(0, 4, 16), camL = V3(0, 2, 0), wantP = V3(), wantL = V3(), at = s => X(F[s].draw)
  get('/api/rules').then(r => { for (const k in r.moves) tips[k] = r.moves[k].text; if (M && M.rounds[ri] && phase !== 'wait') decks(M.rounds[ri]) }).catch(() => { })
  const after = (sec, fn) => timers.push({ l: sec, fn }), cue = (k, at, fn) => { if (!cued[k] && t >= at) { cued[k] = 1; fn() } }
  function pop(s, p, cls = '', color = '#fff', size = 34, life = 1) { const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = s; el.style.color = color; $('pops').append(el); if (pops.length > 22) pops.shift().el.remove(); pops.push({ el, p: p.clone(), l: life, life, size, rot: rnd(5, -5), rise: rnd(1.5, .8) }) }
  function clear() { pops.forEach(p => p.el.remove()); pops = []; timers = []; pp.forEach(p => p.l = 0); rk.forEach(r => r.l = 0);[...rings.list, ...orbs.list, ...F.a.ghosts, ...F.b.ghosts].forEach(r => { r.l = 0; r.m.visible = false }); craters.list.forEach(c => c.m.visible = false); shake = flash = inv = punch = lines = stop = 0 }
  const line = (a, b = '') => { const h = a ? `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}` : ''; if ($('msg').dataset.h !== h) { $('msg').dataset.h = h; $('msg').innerHTML = h } }

  async function poll() {
    try {
      M = await get(`/api/match/${mid}/replay`)
      for (const s of SIDES) if (M[s]) { F[s].name = M[s].name; paint(s, s === 'b' ? apart(M.a.color, M.b.color) : M.a.color); $('n' + s).textContent = M[s].name }
      document.title = M.b ? `${M.a.name} vs ${M.b.name} | The Big Cheese` : 'The Big Cheese'
      const tabs = M.rounds.length + M.status; if ($('jump').dataset.k !== tabs) $('jump').dataset.k = tabs, $('jump').innerHTML = M.rounds.map((r, i) => `<button data-i="${i}">R${i + 1}</button>`).join('') + (M.status === 'done' ? '<button data-i="end" aria-label="Finale">🧀</button>' : ''); mark()
      if (phase === 'wait') { if (M.rounds.length > ri) begin(ri); else if (M.status === 'done') ending() }
    } catch (e) { if (e.message === '404') { phase = 'missing'; return } }
    if (!M || M.status !== 'done') setTimeout(poll, 1500)
  }
  const mark = () => document.querySelectorAll('#jump button').forEach(b => b.classList.toggle('on', phase === 'end' ? b.dataset.i === 'end' : phase !== 'wait' && +b.dataset.i === ri))
  function begin(i) {
    ri = i; bi = -1; t = 0; phase = 'intro'; slow = 1; cued = {}; bubbles = []; clear(); setScene(i % 6); big.visible = dragon.visible = rays.visible = false; const r = M.rounds[i]
    for (const s of SIDES) { const x = s === 'a' ? 4 : 8; Object.assign(F[s], { hp: 100, shown: 100, st: 4, ev: null, stunned: false, x, px: x, draw: x, mid: null, air: 0, sup: 0, over: false }); if (r.taunts[s]) bubbles.push({ s, text: r.taunts[s] }) }
    decks(r); mark(); sound.music(paused ? 0 : i + 1); sound.play('gong')
  }
  function decks(r) { for (const s of SIDES) $('d' + s).innerHTML = `<h2><span>${esc(F[s].name)}</span><span>${r.decks[s].length} cards</span></h2>` + (r.decks[s].map((c, i) => `<div class="card ${c.round === r.round ? 'new' : ''}" style="--c:${F[s].color}" data-i="${i}" title="${esc(tips[c.move] || '')}"><b>${esc(c.move.replace('_', ' '))}</b><code>${esc(c.when.join(' and ') || 'always')}</code><i>${c.name ? esc(c.name) + ' ' : ''}R${c.round}</i></div>`).join('') || '<p>No cards yet.</p>') }
  function mark1(s, i) { const d = $('d' + s); d.querySelectorAll('.hot').forEach(e => e.classList.remove('hot')); const e = i == null ? null : d.querySelector(`[data-i="${i}"]`); if (e) { e.classList.add('hot'); d.scrollTop = e.offsetTop - d.offsetTop - 150 } }
  function next() {
    const r = M.rounds[ri]; bi++; t = 0; hitDone = false; slow = 1; cued = {}
    if (bi >= r.beats.length) { phase = 'outro'; dur = 1; mark1('a'); mark1('b'); for (const s of SIDES) { F[s].ev = null; F[s].draw = F[s].x } sound.play(r.winner ? 'cheer' : 'gong'); if (r.winner) for (let i = 0; i < r.prize + r.bonus; i++) after(.3 + i * .16, () => { sound.play('wedge'); burst(V3(at(r.winner), 5, 0), 16, [GOLD, '#ff9f1c'], 5) }); return }
    phase = 'beat'; const b = r.beats[bi]
    for (const s of SIDES) { const f = F[s], e = b[s]; f.wasStunned = f.stunned; f.px = f.x; f.ev = e; f.mid = null; mark1(s, e.card) }
    for (const s of SIDES) F[s].mid = midx(s)
    const loud = SIDES.some(s => b[s].dmg || b[s].boo || ATT(b[s]))
    dur = SIDES.some(s => b[s].move === 'fondue') ? 2.7 : SIDES.some(s => b[s].dmg >= 18) ? 1.55 : loud ? 1.2 : .9
    shot = SIDES.some(s => b[s].move === 'fondue') ? 9 : Math.floor(seeded(ri * 31 + bi) * 5)
    if (r.ko && bi === r.beats.length - 1) { slow = .5; dur = Math.max(dur, 1.9) }
  }
  const ATT = e => ['hit', 'blocked', 'parried', 'dodged', 'stuffed', 'whiff'].includes(e.result)
  function ending() { phase = 'end'; t = 0; bubbles = []; boomed = false; clear(); setScene(5); mark1('a'); mark1('b'); sun.color.set('#fff3d0'); hemi.color.set('#ffe9c0'); hemi.groundColor.set('#8a5aa0'); sceneI = -1; mark(); sound.music(0); sound.play('dragon'); for (const s of SIDES) Object.assign(F[s], { ev: null, air: 0, mid: null }) }
  function midx(s) { // Where a fighter stands when attacks land: the same movement as the engine.
    const back = { dodge: -1, retreat: -2 }, adv = { dash: 3, jump_kick: 3 }, pos = { a: F.a.px, b: F.b.px }
    for (const k of SIDES) pos[k] = cl(pos[k] + (back[F[k].ev.move] || 0) * F[k].face, 0, 12)
    const left = { a: adv[F.a.ev.move] || 0, b: adv[F.b.ev.move] || 0 }; while (left.a || left.b) { const mv = SIDES.filter(k => left[k]); if (pos.b - pos.a - 1 < mv.length) break; mv.forEach(k => { pos[k] += F[k].face; left[k]-- }) }
    return pos[s]
  }
  function slam(p, power, color) { // One landed hit. power 0 to 1.
    const bigHit = power > .5; burst(p, bigHit ? 90 : 34, [color, '#ffffff', GOLD], bigHit ? 15 : 9); orb(p, color, bigHit ? 4.4 : 1.35, bigHit ? .5 : .3); ring(p, '#ffffff', bigHit ? 5.5 : 2.2, { life: .4 }); ring(p, color, bigHit ? 8 : 3.4, { flat: true, life: .6 })
    shake = Math.max(shake, bigHit ? .75 : .26); stop = Math.max(stop, bigHit ? .17 : .06); punch = Math.max(punch, bigHit ? 1 : .35); if (bigHit) { inv = .085; flash = Math.max(flash, .5); lines = 1; crater(p.x, 1.8); debris(V3(p.x, .1, 0), 22, 8) } else debris(V3(p.x, .1, 0), 4, 4)
    flashLight.position.copy(p).setZ(4); flashLight.color.set(color); flashLight.intensity = bigHit ? 70 : 22; cheer = Math.max(cheer, bigHit ? 1 : .4); sound.play(bigHit ? 'smash' : 'hit')
  }
  function impact() {
    const r = M.rounds[ri], b = r.beats[bi]; hitDone = true
    for (const s of SIDES) {
      const o = other(s), e = b[s], me = F[s], op = F[o], mx = X(me.mid), ox = X(op.mid), col = me.color, res = e.result, y = e.move === 'sweep' ? .5 : e.move === 'uppercut' ? 2.7 : 2.1, p = V3(ox - op.face * .35, y, .2), top = V3(ox, 4, 0)
      if (res === 'hit') { const strong = e.dmg >= 18; slam(p, strong ? 1 : .2, e.move === 'fondue' || e.move === 'cheese_throw' ? GOLD : col); pop('-' + e.dmg, top, 'dmg', '#fff', strong ? 64 : 42); if (strong && (s === 'a' || !(b.a.result === 'hit' && b.a.dmg >= 18))) pop(WORDS[(bi + ri + e.dmg) % 8], V3(b[o].result === 'hit' && b[o].dmg >= 18 ? (mx + ox) / 2 : ox, 5.1, 0), 'word', GOLD, 58, 1.3) }
      else if (res === 'blocked') { ring(p, '#9fe0ff', 2.6); orb(V3(ox, 1.8, 0), '#7fd4ff', 2.3); burst(p, 14, ['#bfe6ff'], 6); pop('BLOCK -' + e.dmg, top, '', '#bfe6ff', 28); sound.play('block'); shake = Math.max(shake, .12) }
      else if (res === 'parry') { const q = V3(mx + me.face * .8, 2.2, .2); ring(q, '#fff', 4.5); ring(q, '#aef', 2.6, { life: .3 }); orb(q, '#9fd8ff', 2.4); burst(q, 60, ['#fff', col, '#aef'], 14); flash = Math.max(flash, .45); shake = Math.max(shake, .5); stop = .16; punch = 1; lines = .8; pop('PARRIED -' + e.dmg, top, 'dmg', '#fff', 46); sound.play('parry') }
      else if (res === 'dodged') { pop('VANISHED!', top, '', '#bfffd5', 30); sound.play('vanish') }
      else if (res === 'stuffed') { pop('STUFFED', V3(mx, 4.2, 0), '', '#ff9f1c', 30); if (e.move === 'fondue') { burst(V3(mx, 2, 0), 60, [GOLD, '#ff7a1a'], 10); orb(V3(mx, 2, 0), '#ff7a1a', 2.6) } }
      else if (res === 'whiff') { pop('miss', V3(mx + me.face * 1.3, 3.4, 0), '', '#ffffffb0', 22); if (e.move !== 'fondue') sound.play('swing') }
      else if (res === 'healed') { pop('NOM +' + (e.hp - me.hp), V3(mx, 4, 0), '', '#7cf25a', 42); burst(V3(mx, 1.6, 0), 50, ['#7cf25a', GOLD], 4, { grav: 5, life: 1.2 }); ring(V3(mx, 0, 0), '#7cf25a', 3, { flat: true }); sound.play('eat') }
      else if (res === 'interrupted') pop('SNACK RUINED', V3(mx, 4.6, 0), '', '#ff4d6d', 28)
      if (e.boo) { pop('BOO! -' + e.boo, V3(mx, 4.9, 0), 'word', GOLD, 44, 1.2); burst(V3(mx, 2.6, 0), 26, [GOLD, '#ff9f1c', '#e8a90c'], 7); shake = Math.max(shake, .2); cheer = 1; sound.play('boo') }
      if (e.splat) { const q = V3(X(e.x) - me.face * .9, 1.6, 0); after(.28, () => { pop('WALL SPLAT', V3(X(e.x), 5.4, 0), 'word', '#ff4d6d', 42, 1.1); burst(q, 60, [GOLD, '#fff'], 12); debris(q, 34, 10); ring(q, '#fff', 5); shake = Math.max(shake, .8); sound.play('wall') }) }
      if (e.move === 'rest' && !b[o].dmg) { ring(V3(mx, 0, 0), col, 4.5, { flat: true, life: .7 }); orb(V3(mx, 1.6, 0), col, 2.4, .35); burst(V3(mx, .3, 0), 40, [col, '#fff'], 7, { grav: 6, life: 1 }); shake = Math.max(shake, .22) }
    }
    for (const s of SIDES) { const f = F[s], e = b[s]; f.hp = e.hp; f.st = e.st; f.stunned = e.stunned; if (e.st >= 10 && !f.over) { f.over = true; pop('POWER MAXED!', V3(X(e.x), 5.6, 0), 'word', GOLD, 40, 1.3); sound.play('power') } if (f.hp > 0 && f.hp <= 35 && !f.rage) { f.rage = true; pop('LIMIT BREAK', V3(X(e.x), 6.1, 0), 'word', '#fff2a0', 46, 1.4); ring(V3(X(e.x), 0, 0), GOLD, 7, { flat: true, life: .8 }); sound.play('power') } if (f.hp > 35) f.rage = false }
    if (r.ko && bi === r.beats.length - 1) { const l = other(r.winner), p = V3(X(F[l].mid), 1.6, 0); flash = 1.1; shake = 1.5; stop = .35; inv = .12; punch = 1.6; lines = 1; orb(p, '#ffffff', 11, 1.1); orb(p, GOLD, 7, .9); ring(p, GOLD, 16, { life: 1.1 }); ring(p, '#fff', 20, { flat: true, life: 1.2 }); burst(p, 260, ['#fff', GOLD, '#ff4d6d'], 24, { life: 1.6 }); debris(p, 60, 14); crater(p.x, 3.6); line('K.O.'); after(1.5, () => line('')); cheer = 2; sound.music(0); sound.play('ko') }
    if (calm) { shake = flash = inv = punch = lines = 0 }
  }

  /* ---------- per frame ---------- */
  function pose(f, s) {
    const bob = Math.sin(clock * 5 + (s === 'a' ? 0 : 2)), idle = S.idle.slice(); idle[1] += bob * 3; idle[2] += bob * 6; idle[4] -= bob * 5
    if (phase === 'intro') return mix(S.face, idle, ease((t - 1.9) / .3))
    if (phase === 'outro') { const w = M.rounds[ri].winner, k = ease(t / .4); if (!w) return idle; return mix(idle, w === s ? S.win : M.rounds[ri].ko ? S.down : S.sad, k) }
    if (phase !== 'beat' || !f.ev) return idle
    const e = f.ev, o = F[other(s)].ev, m = e.move, hurt = o.result === 'hit' || o.result === 'parry' || e.boo, launched = o.dmg >= 18; let wind = S[m + '0'] || S[m] || idle, hit = S[m] || idle
    if (m === 'stunned') wind = hit = S.down
    if (m === 'idle') wind = hit = idle
    if (m === 'rest') { wind = wind.slice(); wind[1] += Math.sin(clock * 60) * 2 }
    const from = f.wasStunned && m === 'stunned' ? S.down : idle
    if (t < .2) return mix(from, wind, ease(t / .2)); if (t < HIT - .08) return wind
    if (t < HIT) return mix(wind, hit, ease((t - HIT + .08) / .08))
    if (hurt) { const d = f.stunned || f.hp <= 0 ? S.down : S.hurt, k = ease((t - HIT) / .1), v = launched ? S.fly : S.hurt; return t < .7 ? mix(hit, v, k) : mix(v, d === S.hurt ? idle : d, ease((t - .7) / .18)) }
    return t < .76 ? hit : mix(hit, m === 'stunned' ? S.down : idle, ease((t - .76) / .24))
  }
  function fighters(dt) {
    for (const s of SIDES) {
      const f = F[s], o = F[other(s)], e = f.ev; let x = f.x, air = 0, vanish = false
      if (phase === 'beat' && e) {
        const late = e.move === 'jump_kick' ? ease((t - .1) / .3) : ease(t / .36); x = t < HIT ? lerp(f.px, f.mid, late) : lerp(f.mid, e.x, ease((t - HIT) / .28))
        const melee = v => MELEE.includes(v.move) && TOUCH.includes(v.result)
        if (melee(e) && t > .28 && t < .78) { const reach = ['kick', 'jump_kick', 'sweep'].includes(e.move) ? 1.1 : .85, gap = Math.abs(o.mid - f.mid) - reach, q = t < HIT ? ease((t - .28) / .12) : 1 - ease((t - .52) / .24); if (gap > 0) x += f.face * gap * q * (melee(o.ev) ? .5 : 1) }
        const moving = Math.abs(f.mid - f.px) > 1.5 || MELEE.includes(e.move)
        if (['dash', 'jump_kick', 'dodge'].includes(e.move) && t > .06 && t < .3 && !calm) { vanish = Math.sin(t * 160) > .1; cue('v' + s, .06, () => { sound.play(e.move === 'dash' ? 'dash' : 'vanish'); ring(V3(X(f.px), 1.7, 0), '#fff', 1.7, { life: .25 }) }) }
        if (MELEE.includes(e.move)) cue('s' + s, .3, () => sound.play('swing'))
        if (e.move === 'rest') { cue('r' + s, .04, () => sound.play('power')); if (Math.random() < dt * 50) levitate(X(x)) }
        if (e.move === 'fondue') { cue('f' + s, 0, () => sound.play('charge', dur * HIT)); if (t < HIT && Math.random() < dt * 70) levitate(X(x)); if (e.result !== 'stuffed') cue('b' + s, HIT - .04, () => sound.play('beam', dur * .4)) }
        if (e.move === 'cheese_throw') cue('c' + s, .28, () => sound.play('blast'))
        if (t > HIT && (o.ev.dmg >= 18 || (e.splat && o.ev.dmg)) && e.move !== 'fondue') air = Math.sin(cl((t - HIT) / .42) * Math.PI) * 1.7
        if (moving && t > .08 && t < .6) { f.gt = (f.gt || 0) - dt; if (f.gt <= 0) { ghost(f, .3); f.gt = .035 } }
        if (e.move === 'dash' && t < .36) for (let i = 0; i < 2; i++) spark(V3(X(x), .15, rnd(.4, -.4)), V3(-f.face * rnd(6, 2), rnd(3), rnd(1, -1)), '#cdbfae', .5, .5, 0)
      }
      f.draw = x; f.air = air
      const target = phase === 'end' ? M.winner === s || !M.winner ? 1 : 0 : phase === 'outro' ? M.rounds[ri].winner === s ? 1 : 0 : phase === 'intro' ? 0 : f.hp > 0 && (f.st >= 9 || f.hp <= 35) ? 1 : 0; f.sup = lerp(f.sup, target, cl(dt * 7))
      poseBody(f, pose(f, s), x, air); f.g.visible = !vanish
      const charging = phase === 'beat' && e && t < .7 && (e.move === 'rest' || e.move === 'fondue') ? 1 : 0, want = f.hp <= 0 ? 0 : phase === 'intro' ? .4 + ease((t - 1.2) / .5) * .5 : .14 + f.st * .045 + f.sup * .55 + charging * .4; f.power = lerp(f.power, want, cl(dt * 6))
      f.auraU.a.value = f.power; f.auraU.c.value.copy(tmpC.set(f.color || '#fff')).lerp(hot('#ffc21a', 1.5), f.sup * .85); f.aura.visible = !vanish; dir.copy(camera.position).sub(f.g.position).setY(0).normalize().multiplyScalar(-1.1); f.aura.position.set(X(x) + dir.x, 2.45 + air, dir.z); f.aura.scale.set(.9 + charging * .35, .92 + charging * .3 + f.sup * .1, 1); f.aura.rotation.y = Math.atan2(camera.position.x - X(x), camera.position.z)
      if (Math.random() < dt * (6 + f.power * 60) && !calm) spark(V3(X(x) + rnd(.9, -.9), rnd(.5), rnd(.6, -.6)), V3(0, rnd(5, 2), 0), f.sup > .5 ? GOLD : f.color || '#fff', .2, .7, 0, .5)
      if (f.sup > .5 && !paused && Math.random() < dt * 5) { f.zap = .1; if (Math.random() < .3) sound.play('zap') } f.zap = (f.zap || 0) - dt; if (f.zap > 0) for (let i = 0; i < 2; i++) bolt(V3(X(x), 1.8 + air, 0), 1.1)
      const guard = phase === 'beat' && e && (e.move === 'block' || e.move === 'parry') ? cl(Math.sin(cl(t / .85) * Math.PI) * 1.4) : 0; f.shield.visible = guard > .01; f.shield.position.set(X(x) + f.face * .3, 1.75, 0); f.shield.rotation.y = clock * 1.5; f.shield.material.opacity = guard * (e?.move === 'parry' ? .5 : .32); f.shield.material.color.copy(hot(e?.move === 'parry' ? '#ffffff' : '#7fd4ff', 1.4)); f.shield.scale.setScalar(.86 + guard * .14)
      if (phase === 'beat' && e?.move === 'stunned') for (let k = 0; k < 3; k++) wedge(V3(X(x) + f.j.head.x + Math.cos(clock * 5 + k * 2.1) * .7, f.j.head.y + .6, Math.sin(clock * 5 + k * 2.1) * .7), .42, clock * 3 + k)
      if (phase === 'beat' && e?.move === 'nibble' && t < .8) wedge(f.g.position.clone().add(f.j.h1).add(V3(f.face * .15, .15, .1)), .8 * (t < HIT ? 1 : 1 - ease((t - HIT) / .3)), 1)
      if (phase === 'beat' && e?.boo && t > .1 && t < HIT) { const q = (t - .1) / (HIT - .1); for (let k = 0; k < 4; k++) wedge(V3(lerp(X(x) + (k - 1.5) * 2.4, X(x), q), lerp(2, 2.5, q) + Math.sin(q * Math.PI) * 2.2, lerp(-9, 0, q)), .8, clock * 12 + k) }
    }
  }
  function kiAttacks(dt) {
    hideBeams(); let storm = 0
    if (phase === 'beat') for (const s of SIDES) {
      const f = F[s], e = f.ev, o = F[other(s)], { beamU, beam, beamCore, beamOut, beamHead, ball } = BEAM[s]; if (!e) continue; const hands = f.g.position.clone().add(f.j.h1).add(f.g.position.clone().add(f.j.h2)).multiplyScalar(.5); hands.x += f.face * .25; hands.z = .1
      if (e.move === 'cheese_throw') {
        if (t < .3) { ball.visible = true; ball.position.copy(hands); ball.scale.setScalar(.12 + t * 1.2 + Math.sin(clock * 50) * .03) }
        const stopAt = e.result === 'hit' || e.result === 'blocked' || e.result === 'parried' ? X(o.draw) : e.result === 'stuffed' ? null : X(f.mid) + f.face * 22, from = X(f.mid) + f.face * .9
        const fly = q => { const p = V3(q, 2.05, .1); wedge(p, 1.3, clock * 22); ball.visible = true; ball.position.copy(p); ball.scale.setScalar(.5); if (!paused) for (let i = 0; i < 3; i++) spark(p, V3(rnd(1, -1), rnd(1, -1), rnd(1, -1)), i ? GOLD : '#ff9f1c', .5, .4, 0) }
        if (stopAt != null) { if (t >= .3 && t < HIT) fly(lerp(from, stopAt, (t - .3) / (HIT - .3))); else if (t >= HIT && t < .58 && e.result === 'parried') fly(lerp(stopAt, X(f.draw), (t - HIT) / .16)) }
      }
      if (e.move === 'fondue') {
        const stuffed = e.result === 'stuffed'
        if (t < HIT) { const k = t / HIT; storm = Math.max(storm, ease(k * 1.4)); ball.visible = true; ball.position.copy(hands); ball.scale.setScalar(.08 + k * k * .75 + Math.sin(clock * 60) * .04); flashLight.position.copy(hands).setZ(2.6); flashLight.color.set(GOLD); flashLight.intensity = Math.max(flashLight.intensity, k * 26); shake = Math.max(shake, calm ? 0 : k * .13); if (!paused) for (let i = 0; i < 3; i++) { const a = rnd(TAU), d = rnd(3.4, 1.5), q = V3(hands.x + Math.cos(a) * d, hands.y + Math.sin(a) * d, rnd(1, -1)); spark(q, hands.clone().sub(q).multiplyScalar(3.2), GOLD, .26, .3, 0, 0) } if (Math.random() < .3) bolt(hands, .8 * k) }
        else if (t < .86 && !stuffed) {
          const q = (t - HIT) / .44, reach = clash() && q < .62 ? Math.abs((at('a') + at('b')) / 2 + Math.sin(clock * 9) * .35 - hands.x) : TOUCH.includes(e.result) ? Math.abs(X(o.draw) - hands.x) : Math.min(TILE * 5.4, 40), w = Math.sin(cl(q * 1.15 + .12) * Math.PI) ** .5 * .72 * (1 + Math.sin(clock * 55) * .07), len = reach * ease(q * 9); storm = 1 - ease((q - .7) / .3)
          beam.visible = beamHead.visible = true; beam.position.copy(hands); beam.scale.x = 1; beam.rotation.y = f.face > 0 ? 0 : Math.PI; beamCore.scale.set(len, w * .5, w * .5); beamOut.scale.set(len, w * 1.15, w * 1.15); beamU.a.value = cl((1 - q) * 5); beamHead.position.set(hands.x + f.face * len, hands.y, .1); beamHead.scale.setScalar(w * 1.45)
          ball.visible = true; ball.position.copy(hands); ball.scale.setScalar(w * .8); flashLight.position.copy(beamHead.position).setZ(4); flashLight.color.set(GOLD); flashLight.intensity = 60; if (!calm) { shake = Math.max(shake, .38); lines = Math.max(lines, .55); punch = Math.max(punch, .3) } if (!paused) { burst(beamHead.position, 3, [GOLD, '#ff9f1c', '#fff'], 12); if (Math.random() < .5) debris(V3(beamHead.position.x, .1, 0), 2, 7) }
        }
      }
    }
    dark = lerp(dark, storm, cl(dt * 9)); skyU.dark.value = dark; sun.intensity = 2.6 - dark * 1.7; hemi.intensity = 1.5 - dark * .8
  }
  function finale(dt) {
    const w = M.winner, land = 1.5; big.visible = dragon.visible = rays.visible = true; rays.material.uniforms.a.value = .5 * ease((t - land) / .8); dark = lerp(dark, .75, cl(dt * 3)); skyU.dark.value = dark; hideBeams()
    for (let i = 0; i < DN; i++) { const q = clock * .42 - i * .062, r = 11 + Math.sin(q * .7) * 2, m = segs[i]; m.position.set(Math.cos(q) * r, 8.4 + Math.sin(q * 2.1) * 2.6, -8 + Math.sin(q) * 5.5); if (i) m.lookAt(segs[i - 1].position) } { const q = clock * .42 + .062; segs[0].lookAt(Math.cos(q) * 11, 8.4 + Math.sin(q * 2.1) * 2.6, -8 + Math.sin(q) * 5.5) }
    const drop = t < land ? lerp(24, 7, (t / land) ** 2) : 7 + Math.sin(clock * 1.6) * .18; big.position.set(0, drop, 0); big.rotation.set(.15, Math.sin(clock * .7) * .7, clock * .25)
    SIDES.forEach(s => { const f = F[s], won = !w || w === s, x = w ? won ? 6 : 8.7 : s === 'a' ? 4.9 : 7.1, face = f.face; if (w) f.face = won ? 1 : -1; f.hp = 100; f.draw = f.x = x; f.sup = lerp(f.sup, won ? 1 : 0, cl(dt * 4)); f.power = won ? .95 : .05; const p = (won ? S.win : S.sad).slice(); if (won && !w) p[4] = 150; p[1] += Math.sin(clock * 5) * 2; poseBody(f, p, x, 0); f.g.visible = true; f.shield.visible = false; f.aura.visible = true; f.auraU.a.value = f.power; f.auraU.c.value.copy(hot(won ? '#ffc21a' : f.color, 1.4)); f.aura.position.set(X(x), 2.6, -.25); f.aura.scale.set(1.15, 1.1, 1); f.aura.rotation.y = Math.atan2(camera.position.x - X(x), camera.position.z); if (won && Math.random() < dt * 14) f.zap = .08; f.zap = (f.zap || 0) - dt; if (f.zap > 0) bolt(V3(X(x), 1.8, 0), 1.2); if (!won && t > land) wedge(V3(X(x) - 1.3, .25, .5), .6, .4); f.face = face })
    if (t > land && !boomed) { boomed = true; const p = V3(0, 6, 0); burst(p, 280, [GOLD, '#ff9f1c', '#fff'], 20, { life: 1.8 }); orb(p, GOLD, 10, 1); ring(p, '#fff', 14, { life: 1 }); ring(p, GOLD, 18, { flat: true, life: 1.2 }); debris(V3(), 50, 11); if (!calm) { shake = 1.1; flash = .9 } cheer = 3; sound.play('smash'); sound.play('win'); sound.play('cheer') }
    if (t > land && !calm && !paused && Math.random() < dt * 40) spark(V3(rnd(12, -12), 11, rnd(3, -5)), V3(rnd(1, -1), -2, 0), [GOLD, '#ff9f1c', (F[w || 'a']).color][Math.random() * 3 | 0], .4, 4, -.6, .3)
    if (t > land) cheer = Math.max(cheer, .8)
    line(t < land ? '' : w ? F[w].name : 'Cheese shared', t < land ? '' : (w ? 'wins THE BIG CHEESE' : 'Half a wheel each') + ` · ${M.a.cheese} : ${M.b.cheese} · ${M.reason}`)
  }
  function view(dt) {
    const asp = camera.aspect, half = Math.tan(camera.fov * Math.PI / 360), mx = (at('a') + at('b')) / 2, gap = Math.abs(at('a') - at('b')); let ang = Math.sin(clock * .23) * .22, dist, high = 3, look = 2.05, k = 3.2
    dist = Math.max(9.4, (gap + 7) / (2 * half * asp)); wantL.set(mx, look, 0)
    if (phase === 'intro') { k = 5; const s = t < .95 ? 'a' : t < 1.9 ? 'b' : null; if (s && ri === 0 || s && bubbles.some(b => b.s === s)) { const f = F[s]; if (!cued['i' + s]) { cued['i' + s] = 1; camP.set(at(s) + f.face * 5.2, 1.4, 4.4); camL.set(at(s), 2.5, 0) } wantP.set(at(s) + f.face * 4.2, 1.9, 4.6); wantL.set(at(s), 2.45, 0); return go(dt, 1.2) } if (!s && !cued.wide) { cued.wide = 1; camP.set(mx + 7, 7, dist * .9) } }
    else if (phase === 'beat') {
      const both = clash(), fo = SIDES.find(s => F[s].ev?.move === 'fondue')
      if (both) { high = 1.5; dist *= t < HIT ? .82 : 1; ang = Math.sin(t * 3) * .3; k = 4 }
      else if (shot === 9 && fo) { const f = F[fo]; if (t < HIT - .03) { if (!cued.fc) { cued.fc = 1; camP.set(at(fo) + f.face * 4.4, .9, 3.6) } wantP.set(at(fo) + f.face * 3, 1.6, 4 * Math.max(1, 1.2 / asp)); wantL.set(at(fo) + f.face * .2, 1.9, 0); return go(dt, 2) } if (!cued.fw) { cued.fw = 1; camP.set(at(fo) - f.face * 5, 3.6, dist * .75) } ang = -f.face * .42; k = 2.4 }
      else { ang += [0, .3, -.3, .14, -.14][shot]; if (shot > 2) high = 1.2; if (hitDone && Math.max(F.a.ev?.dmg || 0, F.b.ev?.dmg || 0) >= 18) { dist *= .84; k = 6 } }
      if (M.rounds[ri].ko && bi === M.rounds[ri].beats.length - 1 && hitDone) { ang += (t - HIT) * 1.1; high = 1.5; dist *= .9 }
    } else if (phase === 'outro') { const w = M.rounds[ri].winner; if (w) { wantL.x = lerp(mx, at(w), .55); dist = Math.max(8.6, dist * .84); high = 1.5; ang = F[w].face * .3 + t * .05 } }
    else if (phase === 'end') { dist = Math.max(15, 6.2 / (half * asp)); high = 2.4; ang = Math.sin(clock * .2) * .3; wantL.set(M.winner ? .8 : 0, 4.2, 0); k = 1.6 }
    else { ang = clock * .1 % TAU > Math.PI ? .5 : -.5; ang = Math.sin(clock * .12) * .6; dist = 17; high = 4.5; k = 1; wantL.set(0, 2.6, 0) }
    wantP.set(wantL.x + Math.sin(ang) * dist, high, Math.cos(ang) * dist); go(dt, k)
  }
  function go(dt, k) { const q = cl(1 - Math.exp(-k * dt)); camP.lerp(wantP, q); camL.lerp(wantL, cl(1 - Math.exp(-k * 1.5 * dt))); camera.position.copy(camP); camera.fov = 38 - punch * 5; camera.updateProjectionMatrix(); if (shake > .01) camera.position.add(V3(rnd(shake, -shake) * .5, rnd(shake, -shake) * .4, 0)); camera.lookAt(camL); if (shake > .01) camera.rotation.z += rnd(shake, -shake) * .025 }
  const worldI = () => M && phase !== 'end' ? ri % 6 : phase === 'end' ? 5 : 0
  const M4 = new T3.Matrix4(), Q4 = new T3.Quaternion(), E4 = new T3.Euler()
  function simulate(dt) { // Particles, rocks, rings and the crowd.
    for (let i = 0; i < PN; i++) { const p = pp[i]; if (p.l > 0) { p.l -= dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .05 && p.vy < 0) { p.y = .05; p.vy *= -.4 } } const a = p.l > 0 ? cl(p.l / p.m * 1.4) : 0; pPos[i * 3] = p.x || 0; pPos[i * 3 + 1] = p.l > 0 ? p.y : -99; pPos[i * 3 + 2] = p.z || 0; pCol[i * 4] = p.r || 0; pCol[i * 4 + 1] = p.g || 0; pCol[i * 4 + 2] = p.b || 0; pCol[i * 4 + 3] = a; pSize[i] = p.s || 0 }
    for (const k in pg.attributes) pg.attributes[k].needsUpdate = true
    for (let i = 0; i < RN; i++) { const r = rk[i]; if (r.l > 0) { r.l -= dt; if (!r.float) r.vy -= 18 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.a += dt * 5; if (r.y < r.s * .6 && r.vy < 0) { r.y = r.s * .6; r.vy *= -.35; r.vx *= .6; r.vz *= .6 } } M4.compose(V3(r.x || 0, r.l > 0 ? r.y : -50, r.z || 0), Q4.setFromEuler(E4.set(r.a || 0, r.a || 0, 0)), V3(1, 1, 1).multiplyScalar(r.l > 0 ? r.s * cl(r.l * 3) : .001)); rocks.setMatrixAt(i, M4) } rocks.instanceMatrix.needsUpdate = true; rocks.material.color.set(SCENES[worldI()].ground)
    for (const r of rings.list) { r.m.visible = r.l > 0; if (r.l <= 0) continue; r.l -= dt; const k = 1 - cl(r.l / r.life); r.m.scale.setScalar(.2 + r.size * ease(k)); r.m.material.color.copy(r.c).multiplyScalar((1 - k) ** 1.5); if (!r.flat) r.m.quaternion.copy(camera.quaternion) }
    for (const r of orbs.list) { r.m.visible = r.l > 0; if (r.l <= 0) continue; r.l -= dt; const k = 1 - cl(r.l / r.life); r.m.scale.setScalar(.2 + r.size * ease(k)); r.m.material.uniforms.a.value = (1 - k) ** 1.4 }
    for (const s of SIDES) for (const g of F[s].ghosts) { g.m.visible = g.l > 0; if (g.l > 0) { g.l -= dt; g.m.material.opacity = cl(g.l / g.life) * .7 } }
    seats.forEach((q, i) => { const y = q.y + Math.abs(Math.sin(clock * (5 + q.k * 4) + q.k * 9)) * (.06 + cl(cheer, 0, 1.4) * .5);[[0, 0], [-.32, .42], [.32, .42]].forEach(([dx, dy], k) => crowd[k].setMatrixAt(i, M4.makeTranslation(q.x + dx, y + dy, q.z))) }); crowd.forEach(m => m.instanceMatrix.needsUpdate = true)
    if (worldI() === 5 && !calm && Math.random() < dt * 24) spark(V3(rnd(3, -3), 30, -76), V3(rnd(5, -5), rnd(15, 7), 0), '#ff8a1a', 2.6, 2.4, -9, .2)
    if (worldI() === 5 && !calm && Math.random() < dt * 14) spark(V3(rnd(14, -14), 0, rnd(4, -7)), V3(rnd(.6, -.6), rnd(2, .8), 0), '#ff7a1a', .16, 3, 0, 0)
  }
  function hud() {
    const show = phase === 'intro' || phase === 'beat' || phase === 'outro'; $('hud').hidden = !show; $('msg').classList.toggle('low', phase === 'end' || phase === 'outro'); if (show) {
      const r = M.rounds[ri], prior = ri ? M.rounds[ri - 1].cheese : { a: 0, b: 0 }, c = phase === 'outro' ? r.cheese : prior
      for (const s of SIDES) { const f = F[s]; $('hp' + s).style.width = f.hp + '%'; $('hq' + s).style.width = f.hp + '%'; $('v' + s).textContent = f.hp; $('ki' + s).style.setProperty('--n', f.st * 10 + '%'); $('ki' + s).classList.toggle('max', f.st >= 9); const w = $('w' + s), n = String(c[s]); if (w.dataset.n !== n) { w.dataset.n = n; w.textContent = n < 1 ? '' : n <= 9 ? '🧀'.repeat(n) : `🧀×${n}`; w.setAttribute('aria-label', `${n} wedges`) }
        const l = $('m' + s), name = phase === 'beat' && f.ev ? NAMES[f.ev.move] : ''; if (l.textContent !== name) l.textContent = name; place(l, V3(X(f.draw), -.35, .8), s === 'a' ? -50 : -50); const b = bubbles.find(q => q.s === s), u = $('u' + s), on = phase === 'intro' && b; u.hidden = !on; if (on) { if (u.textContent !== b.text) u.textContent = b.text; place(u, V3(X(f.draw), 4.7, 0), -50) } }
      $('rn').textContent = 'ROUND ' + r.round; $('bt').textContent = phase === 'beat' ? `beat ${bi + 1} / 16` : SCENES[ri % 6].name; $('pr').textContent = `${r.prize} wedge${r.prize > 1 ? 's' : ''} at stake`
      if (phase === 'intro') line(t < 1.9 ? ri === 0 || bubbles.some(b => b.s === (t < .95 ? 'a' : 'b')) ? F[t < .95 ? 'a' : 'b'].name : `Round ${ri + 1}` : 'FIGHT!'); else if (phase === 'outro') { const n = r.prize + r.bonus; line(r.winner ? `${F[r.winner].name} takes the round` : 'Draw', r.winner ? `+${n} cheese wedge${n > 1 ? 's' : ''}${r.bonus ? ' (K.O. bonus)' : ''}` : ri === 5 ? 'Nobody gets the wedges' : 'Wedges carry over') }
    } else if (phase === 'missing') line('No such fight', 'This match does not exist.'); else if (!M) { if (renderer) line('Loading', 'Warming up the fondue') }
    else if (phase === 'wait') M.b ? line(`Round ${M.round}: decks are cooking`, SIDES.map(s => `${M[s].name}: ${M[s].ready ? 'locked in' : 'choosing cards'}`).join(' · ')) : line('Waiting for a rival', `${M.a.name} is warming up`)
    if (!show) for (const s of SIDES) { $('u' + s).hidden = true; $('m' + s).textContent = '' }
    const z = cl(stage.clientWidth / 1100, .46, 1.1), W = stage.clientWidth, H = stage.clientHeight, roof = $('hud').hidden ? 10 : $('hud').offsetHeight + 4, taken = []; for (const p of pops) { const k = p.l / p.life, grow = 1 + cl(k - .84) * 5; p.el.style.fontSize = p.size * z + 'px'; p.el.style.opacity = cl(k * 3); const w = p.el.offsetWidth, h = p.el.offsetHeight; pv.copy(p.p).project(camera)
      const x = cl((pv.x * .5 + .5) * W, w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4)); let y = cl((-pv.y * .5 + .5) * H, roof + h / 2, H - 26)
      for (const q of [...taken, ...taken, ...taken]) if (Math.abs(x - q.x) < (w + q.w) / 2 && Math.abs(y - q.y) < (h + q.h) / 2) y = q.y + (h + q.h) / 2 + 2
      taken.push({ x, y, w, h }); p.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${p.rot}deg) scale(${grow})` }
  }
  const pv = V3(); function place(el, p, off, extra = '') { pv.copy(p).project(camera); const w = stage.clientWidth, h = stage.clientHeight, half = el.offsetWidth / 2 + 4; el.style.transform = `translate(${cl((pv.x * .5 + .5) * w, half, Math.max(half, w - half))}px,${cl((-pv.y * .5 + .5) * h, h * .2, h - 26)}px) translate(${off}%,-50%) ${extra}` }
  function step(dt) {
    clock += dt; clockU.value = clock; const real = dt; if (stop > 0) { stop -= dt; dt *= .06 }
    if (phase === 'intro' || phase === 'beat' || phase === 'outro' || phase === 'end') t += dt * (phase === 'beat' ? slow / dur : 1); if (phase === 'beat' && slow < 1 && hitDone) slow = Math.min(1, slow + dt * .5)
    if (phase === 'intro') { cue('fight', 1.9, () => { sound.play('fight'); punch = calm ? 0 : .8 }); if (t > 2.7) next() }
    else if (phase === 'beat') { if (!hitDone && t >= HIT) impact(); if (t >= 1) { for (const s of SIDES) F[s].x = F[s].ev.x; next() } }
    else if (phase === 'outro' && t > 3.2) { if (ri + 1 < M.rounds.length) begin(ri + 1); else if (M.status === 'done') ending(); else { phase = 'wait'; ri++; mark(); sound.music(0) } }
    timers.forEach(q => q.l -= dt); const due = timers.filter(q => q.l <= 0); timers = timers.filter(q => q.l > 0); due.forEach(q => q.fn())
    wn = 0; boltN = 0; wedges.forEach(w => w.visible = false)
    if (phase === 'end') finale(dt); else { fighters(dt); kiAttacks(dt) }
    const a = bolts.geometry.attributes.position; bolts.geometry.setDrawRange(0, boltN); a.needsUpdate = true; bolts.visible = boltN > 0
    simulate(dt); view(real)
    for (const p of pops) { p.p.y += p.rise * dt; p.l -= dt } pops = pops.filter(p => p.l > 0 || p.el.remove())
    shake *= Math.exp(-6.5 * real); flash *= Math.exp(-9 * real); inv -= real; punch *= Math.exp(-5 * real); lines *= Math.exp(-4.5 * real); cheer *= Math.exp(-1.6 * real); flashLight.intensity *= Math.exp(-9 * real)
    sound.aura(paused || phase === 'wait' ? 0 : cl((F.a.power + F.b.power) / 2.2))
  }
  function draw() {
    if (!renderer) return; const p = pv.copy(camL).project(camera); FX.c.value.set(cl(p.x * .5 + .5), cl(p.y * .5 + .5)); FX.blur.value = calm ? 0 : cl(punch * .13, 0, .2); FX.ca.value = calm ? 0 : cl(punch * .014 + shake * .006, 0, .02); FX.inv.value = inv > 0 && !calm ? 1 : 0; FX.flash.value = flash * .4; FX.lines.value = cl(lines); composer.render()
  }
  function frame(now) {
    const ms = now - last; last = now; const dt = Math.min(.05, ms / 1000 || 0) * speed; if (!paused) step(dt); hud(); draw()
    // Slow machine: render fewer pixels first, then drop the glow.
    if (!document.hidden && ms < 400) { slowFrames = ms > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 1); if (slowFrames > 40) { slowFrames = 0; if (quality > .75) { quality = Math.max(.75, quality * .75); resize() } else if (bloom?.enabled) bloom.enabled = false } }
    requestAnimationFrame(frame)
  }

  /* ---------- controls ---------- */
  const pause = v => { paused = v; $('pp').textContent = v ? 'Play' : 'Pause'; if (v) { sound.aura(0); sound.music(0) } else if (phase !== 'wait' && phase !== 'end') sound.music(ri + 1) }
  $('pp').onclick = () => pause(!paused); $('spd').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? .5 : 1; $('spd').textContent = speed + 'x' }
  $('jump').onclick = e => { const b = e.target.closest('button'); if (!b) return; b.dataset.i === 'end' ? ending() : begin(+b.dataset.i); pause(false) }
  const label = () => { const live = sound.on && sound.running; $('snd').textContent = sound.on ? live ? 'Sound on' : 'Tap for sound' : 'Sound off'; $('snd').classList.toggle('on', live); $('tap').hidden = !sound.on || live }
  $('snd').onclick = async e => { e.stopPropagation(); await sound.set(sound.running ? false : true); label() }
  const wake = async e => { if (e.target?.id === 'snd') return; if (sound.on && !sound.running) { await sound.unlock(); label() } }; addEventListener('pointerdown', wake); addEventListener('keydown', wake); label(); sound.unlock().then(label); setTimeout(label, 600)
  $('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.()
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.target.closest?.('button,a,input')) { if (e.code === 'Space') return }
    if (e.code === 'Space') { e.preventDefault(); return pause(!paused) }
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.code]; if (!d || !M || !M.rounds[ri] || phase === 'end' || phase === 'wait') return; e.preventDefault(); pause(true); seek(ri, cl(bi + d, 0, M.rounds[ri].beats.length - 1), .47)
  })
  function seek(r, b, to) { // Show one beat of one round. Also used to check single frames.
    if (r === 'end') { ending(); while (t < to) step(1 / 60); return draw() }
    if (r !== ri || phase !== 'beat') begin(r); clear(); line(''); const beats = M.rounds[r].beats; for (const s of SIDES) { const q = b ? beats[b - 1][s] : { hp: 100, st: 4, x: s === 'a' ? 4 : 8, stunned: false }; Object.assign(F[s], { hp: q.hp, st: q.st, x: q.x, px: q.x, draw: q.x, stunned: q.stunned }) }
    bi = b - 1; next(); view(1); let n = 0; while (t < to && bi === b && n++ < 600) step(1 / 60); hud(); draw()
  }
  window.__arena = { seek, pause, state: () => ({ phase, ri, bi, t, quality, bloom: bloom?.enabled, beats: M?.rounds[ri]?.beats.length }), info: () => renderer?.info.render }
  setScene(0); resize(); poll(); requestAnimationFrame(frame)
}
