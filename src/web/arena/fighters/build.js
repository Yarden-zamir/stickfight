import * as THREE from '../vendor/three.js'
import { INK, additive, toon } from '../lib/materials.js'
import { TAU, V3, hot } from '../lib/math.js'
import { PIVOT, tileX } from '../lib/ring.js'
import { NOISE, VUV, clockU } from '../lib/shaders.js'
import { stroke } from './brush.js'
import { poseAngles } from './poses.js'
import { FIST, FOOT, SKULL, WIDE } from './skeleton.js'

// Fighter a has a wild mane, fighter b a tall flame. Both shoot up in the golden form. [lean, length, sideways]
const HAIR = {
  a: [
    [0, 0.95, 0],
    [0.5, 0.8, 0.2],
    [0.4, 0.8, -0.25],
    [-0.5, 0.9, 0.3],
    [-0.55, 0.9, -0.3],
    [-1, 0.8, 0],
    [-1.35, 0.7, 0.25],
    [-1.35, 0.7, -0.25],
    [-0.1, 0.85, 0.5],
    [-0.1, 0.85, -0.5],
  ],
  b: [
    [0.15, 1.25, 0],
    [-0.2, 1.35, 0.12],
    [-0.2, 1.35, -0.12],
    [0.35, 1, 0.2],
    [0.35, 1, -0.2],
    [-0.55, 1.1, 0],
    [-0.4, 0.9, 0.35],
    [-0.4, 0.9, -0.35],
  ],
}
const YOKE = [
  [0, 0.15],
  [0.5, 0.15],
  [1, 0.15],
]
const SMEAR = [
  [0, 0.01],
  [0.55, 0.07],
  [0.92, 0.17],
  [1, 0.15],
]
const EYE = '#0c0714'

/** Builds the drawn body of one fighter, and everything that belongs to it: aura, shield, attack zone. */
export function buildFighter(fighter, side, scene) {
  const start = side === 'a' ? 4 : 8
  Object.assign(fighter, {
    side,
    face: side === 'a' ? 1 : -1,
    angles: poseAngles('idle'),
    keyframe: null,
    pos: V3(tileX(start), 0, 0),
    yaw: side === 'a' ? 0 : Math.PI,
    spin: 0,
    flip: 0,
    loose: 0, // 1: the head goes with the neck
    aim: null,
    floor: 'down', // how it lies
    floorT: 1,
    floorClock: null, // null: on its feet
    feet: [1, 2].map(() => ({ p: V3(), from: V3(), to: V3(), k: 1, w: 0 })),
    reach: 0,
    hp: 100,
    stamina: 4,
    power: 0,
    golden: 0,
    glow: 0,
    hatSize: 0,
    fly: false,
    brokeLimit: false,
    joints: {},
    trail: [],
  })
  buildRig(fighter, scene)
  buildLimbs(fighter, scene)
  buildHead(fighter, HAIR[side])
  buildHat(fighter)
  buildBelt(fighter)
  buildAura(fighter, scene)
  buildShield(fighter, scene)
  buildZone(fighter, scene)
  buildLandMark(fighter, scene)
}

/** group stands on the ground, body turns around the hips, rig holds the parts. */
function buildRig(fighter, scene) {
  const group = (fighter.group = new THREE.Group())
  const body = (fighter.body = new THREE.Group())
  const rig = (fighter.rig = new THREE.Group())
  scene.add(group)
  group.add(body)
  body.add(rig)
  body.position.y = PIVOT
  rig.position.y = -PIVOT
  body.rotation.order = 'YXZ'
  fighter.skin = toon('#fff')
  fighter.suit = toon('#fff')
  fighter.skinGlow = new THREE.Color(0)
  fighter.suitGlow = new THREE.Color(0)
  fighter.hairColor = toon('#15101f', { emissive: '#000' })
  fighter.white = toon('#f6efe0')
}

/** A part with an ink outline. */
function inked(geo, material) {
  const mesh = new THREE.Mesh(geo, material)
  const outline = new THREE.Mesh(geo, INK)
  mesh.castShadow = true
  geo.computeBoundingSphere()
  outline.scale.setScalar(1 + 0.05 / Math.max(0.18, geo.boundingSphere.radius))
  mesh.add(outline)
  return mesh
}

function buildLimbs(fighter, scene) {
  const { rig, suit, skin, white } = fighter
  fighter.strokes = {
    torso: stroke(rig, suit, WIDE.torso),
    yoke: stroke(rig, suit, YOKE),
    arm1: stroke(rig, skin, WIDE.arm),
    arm2: stroke(rig, skin, WIDE.arm),
    leg1: stroke(rig, suit, WIDE.leg),
    leg2: stroke(rig, suit, WIDE.leg),
  }
  fighter.smearColor = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, fog: false })
  fighter.smear = stroke(scene, fighter.smearColor, SMEAR, 0)
  fighter.smear.m.castShadow = false
  fighter.smear.show(false)
  // gloves and shoes
  fighter.ends = ['h1', 'h2', 'f1', 'f2'].map(joint => {
    const mesh = inked(new THREE.SphereGeometry(joint[0] === 'f' ? FOOT : FIST, 14, 10), white)
    if (joint[0] === 'f') mesh.scale.set(1.62, 0.8, 1.12)
    rig.add(mesh)
    return { joint, mesh }
  })
}

function buildHead(fighter, hair) {
  const head = (fighter.head = new THREE.Group())
  fighter.rig.add(head)
  head.add(inked(new THREE.SphereGeometry(SKULL, 22, 16), fighter.skin))
  fighter.eyes = [-1, 1].map(z => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ color: EYE }))
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.2), INK.clone())
    eye.scale.set(0.5, 1, 0.8)
    eye.position.set(0.33, 0.04, z * 0.14)
    brow.material.side = THREE.FrontSide
    brow.position.set(0.35, 0.15, z * 0.15)
    brow.rotation.x = z * 0.5
    head.add(eye, brow)
    return eye
  })
  // the eyes of a fighter who is out
  fighter.crosses = [-1, 1].map(z => {
    const cross = new THREE.Group()
    for (const q of [-1, 1]) {
      const bar = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.024, 0.15, 3, 6),
        new THREE.MeshBasicMaterial({ color: EYE }),
      )
      bar.rotation.x = q * 0.8
      cross.add(bar)
    }
    cross.position.set(0.352, 0.04, z * 0.15)
    cross.rotation.y = z * -0.42
    cross.visible = false
    head.add(cross)
    return cross
  })
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.05, 8, 24), fighter.white)
  band.rotation.x = Math.PI / 2
  band.position.y = 0.15
  head.add(band)
  fighter.spikes = hair.map(([lean, length, sideways]) => {
    const geo = new THREE.ConeGeometry(0.17, length * 0.8, 7).translate(0, length * 0.4 + 0.22, 0)
    const spike = new THREE.Mesh(geo, fighter.hairColor)
    const outline = new THREE.Mesh(geo, INK)
    outline.scale.set(1.16, 1.04, 1.16)
    spike.add(outline)
    spike.castShadow = true
    spike.rotation.set(sideways * 1.2, 0, -lean)
    spike.userData = { lean }
    head.add(spike)
    return spike
  })
  // the loose ends of the headband
  fighter.tail = Array.from({ length: 2 }, () => {
    const geo = new THREE.PlaneGeometry(1, 0.13, 8, 1).translate(-0.5, 0, 0)
    const ribbon = new THREE.Mesh(geo, toon('#fff', { side: THREE.DoubleSide }))
    ribbon.position.set(-0.34, 0.13, 0)
    head.add(ribbon)
    return ribbon
  })
}

/** A slice of cheese that melted over the hair: what the crowd gives to those who stall. */
function buildHat(fighter) {
  const hat = (fighter.hat = new THREE.Group())
  const cheese = toon('#ffd23f', { emissive: '#7a4a00', emissiveIntensity: 0.5 })
  const add = (geo, x, y, z, grow) => {
    const mesh = new THREE.Mesh(geo, cheese)
    const outline = new THREE.Mesh(geo, INK)
    outline.scale.setScalar(grow)
    mesh.add(outline)
    mesh.position.set(x, y, z)
    hat.add(mesh)
  }
  add(new THREE.SphereGeometry(0.44, 18, 8, 0, TAU, 0, 1.12), 0, 0.03, 0, 1.06)
  for (const [angle, drip] of [
    [1.25, 0.07],
    [1.85, 0.2],
    [2.5, 0.1],
    [3.14, 0.24],
    [3.8, 0.1],
    [4.45, 0.22],
    [5.05, 0.06],
  ]) {
    const geo = new THREE.CapsuleGeometry(0.062, drip, 4, 8)
    add(geo, Math.cos(angle) * 0.405, 0.2 - drip / 2, Math.sin(angle) * 0.405, 1.12)
  }
  hat.visible = false
  fighter.head.add(hat)
}

function buildBelt(fighter) {
  fighter.belt = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.11, 14), fighter.white)
  fighter.rig.add(fighter.belt)
}

function buildAura(fighter, scene) {
  fighter.auraUniforms = {
    t: clockU,
    c: { value: new THREE.Color() },
    a: { value: 0 },
    seed: { value: fighter.side === 'a' ? 0 : 9 },
  }
  const material = new THREE.ShaderMaterial({
    uniforms: fighter.auraUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: VUV,
    fragmentShader: `varying vec2 vUv;uniform float t,a,seed;uniform vec3 c;${NOISE}
      void main(){vec2 p=(vUv-vec2(.5,.36))*vec2(2.,2.3);float w=fbm(vec2(p.x*3.4+seed,p.y*2.2-t*4.2));p.x+=(w-.47)*(.35+max(0.,p.y)*.75);
      float r=length(vec2(p.x*(1.25+max(0.,p.y)*.9),p.y*(p.y<0.?1.6:.62)));float o=smoothstep(.98,.5,r),i=smoothstep(.12,.72,r);
      float streak=.55+.75*fbm(vec2(p.x*9.+seed,p.y*1.6-t*7.));float v=o*(.05+i*streak)*a;gl_FragColor=vec4(c*v*1.05,v);}`,
  })
  fighter.aura = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 6.6), material)
  fighter.aura.renderOrder = -1
  scene.add(fighter.aura)
}

function buildShield(fighter, scene) {
  const material = new THREE.MeshBasicMaterial({
    color: hot('#7fd4ff', 1.4),
    wireframe: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  fighter.shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 2), material)
  scene.add(fighter.shield)
}

/** The attack zone on the ground during a wind-up: k is how far it is, round a circle instead of a lane. */
function buildZone(fighter, scene) {
  fighter.zoneUniforms = {
    c: { value: new THREE.Color() },
    k: { value: 0 },
    a: { value: 0 },
    round: { value: 0 },
    asp: { value: 1 },
  }
  const material = new THREE.ShaderMaterial({
    uniforms: fighter.zoneUniforms,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    blending: THREE.AdditiveBlending,
    vertexShader: VUV,
    fragmentShader: `varying vec2 vUv;uniform vec3 c;uniform float k,a,round,asp;
      void main(){vec2 q=vUv;float e,f;if(round>.5){float r=length(q-.5)*2.;e=smoothstep(.1,.0,abs(r-.92))+smoothstep(.1,0.,abs(r-(1.-k)*.9));f=step(r,.92)*.22;}
      else{vec2 d=min(q,1.-q)*vec2(asp,1.);e=smoothstep(.09,.03,min(d.x,d.y));float ch=step(.5,fract(q.x*asp*1.2-abs(q.y-.5)*1.2-k*2.));f=step(q.x,k)*(.2+.35*ch);}
      float v=clamp(e+f,0.,1.)*a;gl_FragColor=vec4(c*v*1.5,v);}`,
  })
  fighter.zone = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  fighter.zone.rotation.order = 'YXZ'
  fighter.zone.rotation.x = -Math.PI / 2
  fighter.zone.visible = false
  scene.add(fighter.zone)
}

/** The spot below a flier. */
function buildLandMark(fighter, scene) {
  fighter.tether = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 5), additive('#fff', { opacity: 0.35 }))
  fighter.landMark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 28), additive('#fff', { opacity: 0.6 }))
  fighter.landMark.rotation.x = -Math.PI / 2
  scene.add(fighter.tether, fighter.landMark)
}
