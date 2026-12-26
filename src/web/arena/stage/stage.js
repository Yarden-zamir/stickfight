import { toon } from '../lib/materials.js'
import { V3, clamp, lerp } from '../lib/math.js'
import { GOLD, LANE, RX, RZ, TILE } from '../lib/ring.js'
import { NOISE, clockU } from '../lib/shaders.js'
import { createCrowd } from './crowd.js'
import { flatGround, groundTexture, roughGround } from './ground.js'
import { createMaps } from './maps.js'
import { SCENES } from './scenes.js'
import * as THREE from 'three'

export function createStage() {
  // Scratch values, so that a frame allocates little
  const screenPoint = V3()

  const scene = new THREE.Scene()

  const camera = new THREE.PerspectiveCamera(38, 2, 0.1, 260)
  scene.fog = new THREE.Fog('#000', 24, 95)
  const sun = new THREE.DirectionalLight('#fff', 2.6)
  const hemi = new THREE.HemisphereLight('#fff', '#333', 1.5)
  const flashLight = new THREE.PointLight(GOLD, 0, 30, 1.4)
  sun.position.set(-7, 15, 10)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.0008
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -6, far: 45 })
  scene.add(sun, hemi, flashLight)

  const skyU = {
    t: clockU,
    top: { value: new THREE.Color() },
    mid: { value: new THREE.Color() },
    low: { value: new THREE.Color() },
    dark: { value: 0 },
    stars: { value: 0 },
    open: { value: 1 },
  }

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyU,
      vertexShader:
        'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform float t,dark,stars,open;uniform vec3 top,mid,low;${NOISE}
    void main(){float y=max(d.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.16,y));c=mix(c,top,smoothstep(.12,.6,y));
    vec2 q=vec2(atan(d.x,-d.z)*3.,y*9.);float k=fbm(q*vec2(1.,1.6)+vec2(t*(.03+dark*.5),0.));c=mix(c,mix(low,vec3(1.),.35),smoothstep(.52,.8,k)*(1.-stars)*open*.7*(1.-smoothstep(.3,.75,y)));
    float s=h(floor(d.xy*170.)+floor(d.z*90.));c+=stars*step(.9965,s)*(.6+.4*sin(t*3.+s*900.))*1.6;
    float storm=fbm(q*1.4+vec2(t*.9,t*.2));c=mix(c,vec3(.03,.02,.07)+vec3(1.,.62,.12)*pow(storm,5.)*2.2,dark*.88);gl_FragColor=vec4(c,1.);}`,
    }),
  )

  scene.add(sky)
  const ground = new THREE.Mesh(roughGround, new THREE.MeshStandardMaterial({ roughness: 0.95 }))
  ground.receiveShadow = true
  scene.add(ground)

  // Three lanes, so that a side step reads as a real change of place.
  for (const z of [-1.5, -0.5, 0.5, 1.5]) {
    const l = new THREE.Mesh(
      new THREE.PlaneGeometry(TILE * 12.6, 0.05),
      new THREE.MeshBasicMaterial({
        color: '#fff',
        transparent: true,
        opacity: Math.abs(z) > 1 ? 0.3 : 0.16,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
    )
    l.rotation.x = -Math.PI / 2
    l.position.set(0, 0.03, z * LANE)
    scene.add(l)
  }

  // The ring: a dark floor with a lit edge under the lanes, and the fondue that floods in around it during the meltdown.
  const ringFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(TILE * 13.4, LANE * 3.5),
    new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }),
  )

  ringFloor.rotation.x = -Math.PI / 2
  ringFloor.position.y = 0.01
  ringFloor.receiveShadow = true
  scene.add(ringFloor)
  const edge = new THREE.MeshBasicMaterial({ color: '#ffd23f', fog: false })

  for (const [w, d, x, z] of [
    [RX * 2, 0.13, 0, RZ],
    [RX * 2, 0.13, 0, -RZ],
    [0.13, RZ * 2, RX, 0],
    [0.13, RZ * 2, -RX, 0],
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), edge)
    m.position.set(x, 0.035, z)
    scene.add(m)
  }

  const near = [] // the posts between the camera and the ring
  for (const x of [-RX, RX])
    for (const z of [-RZ, RZ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, z > 0 ? 0.5 : 1.7, 8), toon('#2a1f3a'))
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), edge)
      post.position.set(x, z > 0 ? 0.25 : 0.85, z)
      lamp.position.set(x, z > 0 ? 0.62 : 1.85, z)
      scene.add(post, lamp)
      if (z > 0) near.push(post, lamp)
    }

  /** Whether a post stands between the camera and a point. */
  function hides({ position }, point) {
    const { x, z } = camera.position
    const [dx, dz] = [point.x - x, point.z - z]
    const way = ((position.x - x) * dx + (position.z - z) * dz) / (dx * dx + dz * dz)
    return way > 0 && way < 1 && Math.hypot(x + dx * way - position.x, z + dz * way - position.z) < 0.6
  }

  /** A post right in front of the camera would hide the fight, so it shrinks away. So does one before somebody on the floor. */
  function clearView(lying, dt) {
    for (const part of near) {
      const room = clamp((part.position.distanceTo(camera.position) - 3.2) / 1.6, 0.001)
      const size = lying.some(point => hides(part, point)) ? 0.001 : room
      part.scale.setScalar(Math.min(room, lerp(part.scale.x, size, clamp(dt * 9))))
    }
  }

  const floodU = { t: clockU, a: { value: 0 } }

  const floodShape = new THREE.Shape(
    [
      [-60, -40],
      [60, -40],
      [60, 24],
      [-60, 24],
    ].map(q => new THREE.Vector2(...q)),
  )

  floodShape.holes.push(
    new THREE.Path(
      [
        [-RX, -RZ],
        [-RX, RZ],
        [RX, RZ],
        [RX, -RZ],
      ].map(q => new THREE.Vector2(q[0], -q[1])),
    ),
  )

  const flood = new THREE.Mesh(
    new THREE.ShapeGeometry(floodShape).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: floodU,
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader:
        'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 q;uniform float t,a;${NOISE}
    void main(){vec2 d=max(abs(q)-vec2(${RX.toFixed(2)},${RZ.toFixed(2)}),0.);float far=length(d),f=fbm(q*.55+vec2(t*.25,-t*.4)),b=smoothstep(.62,.7,fbm(q*1.1-vec2(t*.3,t*.2)));vec3 c=mix(vec3(.95,.36,.02),vec3(1.35,.95,.28),smoothstep(.3,.72,f))+b*.35;float rise=smoothstep(26.*(1.-a)+1.,26.*(1.-a)-3.,26.-far*1.3);gl_FragColor=vec4(c,a*rise*smoothstep(34.,14.,far)*.95);}`,
    }),
  )

  flood.position.y = 0.05
  flood.visible = false
  scene.add(flood)
  const crowd = createCrowd({ scene })
  const groundMat = new THREE.MeshStandardMaterial({ roughness: 0.95 })
  const maps = createMaps({ scene, groundMat })
  let shownScene = -1
  let shownMap = null

  /** The finale is held at the volcano in a warmer light. The next setScene starts over. */
  function setFinaleScene() {
    setScene(5)
    sun.color.set('#fff3d0')
    hemi.color.set('#ffe9c0')
    hemi.groundColor.set('#8a5aa0')
    shownScene = -1
  }

  function setScene(i) {
    if (shownScene === i) return
    shownScene = i
    const s = SCENES[i]
    maps.all.forEach(w => w && (w.g.visible = false))
    const map = maps.get(i)
    map.g.visible = true
    crowd.place(map)
    ringFloor.material.map = map.ring
    ringFloor.material.needsUpdate = true
    shownMap = map
    ground.visible = !s.own
    ground.geometry = s.kind === 'planks' ? flatGround : roughGround
    skyU.top.value.set(s.sky[0])
    skyU.mid.value.set(s.sky[1])
    skyU.low.value.set(s.sky[2])
    skyU.stars.value = s.stars || 0
    skyU.open.value = s.indoor ? 0 : 1
    scene.fog.color.set(s.fog)
    sun.color.set(s.sun)
    hemi.color.set(s.sun)
    hemi.groundColor.set(s.fill)
    s.tex = s.tex || groundTexture(s)
    ground.material.map = s.tex
    if (s.kind === 'cracks') s.em = s.em || groundTexture(s, true)
    ground.material.emissiveMap = s.em || null
    ground.material.emissive.set(s.em ? '#ffffff' : '#000')
    ground.material.emissiveIntensity = 2.2
    ground.material.needsUpdate = true
    if (s.own) {
      for (const k of ['map', 'emissiveMap']) {
        const t = ground.material[k]?.clone()
        if (t) {
          t.repeat.set(i === 5 ? 3 : 2.6, i === 5 ? 3 : 2)
          t.needsUpdate = true
        }
        groundMat[k] = t || null
      }
      groundMat.emissive.copy(ground.material.emissive)
      groundMat.emissiveIntensity = 1.6
      groundMat.needsUpdate = true
    }
  }

  const cameraLook = V3(0, 2, 0)
  /** Where in the stereo picture a point of the ring sounds. */
  const pan = p => clamp(screenPoint.copy(p).project(camera).x, -1, 1) * 0.6

  return {
    scene,
    camera,
    crowd,
    maps,
    shownMap: () => shownMap,
    setScene,
    setFinaleScene,
    pan,
    clearView,
    flashLight,
    skyU,
    sun,
    hemi,
    cameraLook,
    edge,
    floodU,
    flood,
  }
}
