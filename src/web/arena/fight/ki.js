import { beamEnds, sec } from './score.js'
import { FWD, chestAt, jointAt } from '../fighters/skeleton.js'
import { additive } from '../lib/materials.js'
import { TAU, V3, clamp, easeOut, hot, lerp, random } from '../lib/math.js'
import { GOLD, SIDES, TILE, TOUCH, calm, otherSide } from '../lib/ring.js'
import { NOISE, clockU } from '../lib/shaders.js'
import * as THREE from 'three'

const FLIGHT_TIME = sec(0.26) // of a thrown wedge

/** The two attacks from a distance: thrown cheese and the beam of the fondue. */
export function createKi({ stage, fighters, show, sparkles, rubble, sound, props, feel }) {
  const { scene, flashLight, skyU, sun, hemi } = stage
  const { burst, spark } = sparkles
  const { debris, crater } = rubble
  const { wedge, bolt } = props
  let storm = 0 // how much the attacks of this frame darken the sky

  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true)
  beamGeo.rotateZ(-Math.PI / 2)
  beamGeo.translate(0.5, 0, 0)

  const beamMat = (U, k) =>
    new THREE.ShaderMaterial({
      uniforms: { ...U, k: { value: k } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader:
        'varying vec2 vUv;varying vec3 p;void main(){vUv=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vUv;varying vec3 p;uniform float t,a,k;${NOISE}void main(){float f=fbm(vec2(p.x*9.-t*16.,vUv.x*9.));vec3 c=mix(vec3(1.,.42,.03),vec3(1.,.95,.6),clamp(f*1.3+k-.3,0.,1.));gl_FragColor=vec4(c*(.3+k*1.05)*(.35+f)*a,a);}`,
    })

  const BEAM = Object.fromEntries(
    SIDES.map(side => {
      const beamU = { t: clockU, a: { value: 0 } }
      const beam = new THREE.Group()
      const beamCore = new THREE.Mesh(beamGeo, beamMat(beamU, 1))
      const beamOut = new THREE.Mesh(beamGeo, beamMat(beamU, 0.25))
      const beamHead = new THREE.Mesh(
        new THREE.SphereGeometry(1, 24, 16),
        additive(hot('#ffb52e', 0.9), { opacity: 0.6 }),
      )
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), additive(hot('#ffd860', 1.7)))
      beam.add(beamCore, beamOut)
      scene.add(beam, beamHead, ball)
      return [side, { beamU, beam, beamCore, beamOut, beamHead, ball }]
    }),
  )

  const hideBeams = () => {
    for (const { beam, beamHead, ball } of Object.values(BEAM)) beam.visible = beamHead.visible = ball.visible = false
  }

  function playKi(dt) {
    hideBeams()
    storm = 0
    if (show.phase === 'beat') for (const side of SIDES) attack(fighters[side], fighters[otherSide(side)])
    feel.dark = Math.max(lerp(feel.dark, storm, clamp(dt * 9)), feel.flood * 0.42)
    skyU.dark.value = feel.dark
    sun.intensity = 2.6 - feel.dark * 1.7
    hemi.intensity = 1.5 - feel.dark * 0.8
  }

  function attack(fighter, rival) {
    const { event, yaw } = fighter
    if (event?.move !== 'cheese_throw' && event?.move !== 'fondue') return
    const beam = event.move === 'fondue'
    const ahead = V3(Math.cos(yaw), 0, -Math.sin(yaw))
    const hands = jointAt(fighter, 'h1')
      .lerp(jointAt(fighter, 'h2'), beam ? 0.5 : 0)
      .addScaledVector(ahead, 0.25)
    if (beam) playBeam(fighter, rival, hands)
    else if (event.result !== 'stuffed') playVolley(fighter, rival, hands, ahead)
  }

  /** A ball of light between the hands. */
  function showBall(fighter, hands, size) {
    const { ball } = BEAM[fighter.side]
    ball.visible = true
    ball.position.copy(hands)
    ball.scale.setScalar(size)
  }

  /** A volley of five shots on spreading arcs that close in on the target: one per contact, three for the last. */
  function playVolley(fighter, rival, hands, ahead) {
    if (show.t < fighter.hitTime - FLIGHT_TIME) {
      showBall(fighter, hands, 0.12 + show.t * 2.4 + Math.sin(show.clock * 50) * 0.03)
      storm = Math.max(storm, show.t * 1.4)
    }
    for (const blow of fighter.blows)
      for (let k = 0; k < (blow.last ? 3 : 1); k++) playShot(fighter, rival, ahead, blow, k)
  }

  function playShot({ side, pos, face }, rival, ahead, blow, k) {
    const caught = blow.kind === 'caught'
    const missed = blow.kind === 'miss'
    const behind = V3(pos.x + face * 15, 0.3, pos.z + blow.side * 1.1) // where a miss lands
    const q = (show.t - (blow.t - FLIGHT_TIME)) / FLIGHT_TIME - k * 0.06
    if (q > 1 && missed)
      show.cue('x' + side + blow.i + k, blow.t, () => {
        burst(behind, 16, [GOLD, '#ff9f1c'], 7)
        debris(behind, 6, 6)
        crater(behind.x, 0.9, behind.z)
        sound.play('tap')
      })
    if (q <= 0 || q > (caught ? 2.2 : 1)) return
    const start = V3(pos.x, pos.y + 2, pos.z).addScaledVector(ahead, 0.9)
    const target = missed ? behind : blow.part === 'head' ? jointAt(rival, 'head') : chestAt(rival)
    const way = clamp(caught && q > 1 ? 2 - q : q) // a caught shot flies back
    const bow = Math.sin(way * Math.PI)
    const at = start.lerp(target, way)
    at.z += bow * (blow.side * 1.5 + (blow.last ? (k - 1) * 0.7 : 0))
    at.y += bow * 0.8
    wedge(at, blow.last ? 1.4 : 1.15, show.clock * 22 + k)
    if (show.paused) return
    for (const color of ['#ff9f1c', GOLD])
      spark(at, V3(random(1, -1), random(1, -1), random(1, -1)), color, 0.55, 0.35, 0)
  }

  function playBeam(fighter, rival, hands) {
    const { t } = show
    const stuffed = fighter.event.result === 'stuffed'
    const fires = stuffed ? 0.3 : fighter.hitTime
    const over = beamEnds(fighter)
    if (t < fires) return chargeBeam(fighter, hands, t / fires)
    if (t >= over || stuffed) return
    const answer = fighter.pains.find(pain => pain.counter)
    if (!answer) return fireBeam(fighter, hands, q => beamEnd(fighter, rival, hands, q), (t - fires) / (over - fires))
    // Caught: it reaches the rival, who sends it back.
    const turns = answer.t - sec(0.14)
    const guard = jointAt(rival, 'h1').lerp(jointAt(rival, 'h2'), 0.5)
    if (t < turns) fireBeam(fighter, hands, () => guard, ((t - fires) / (turns - fires)) * 0.6)
    else fireBeam(fighter, guard, () => chestAt(fighter), (t - turns) / (over - turns))
  }

  function shine(point, intensity, near) {
    flashLight.position.copy(point)
    flashLight.position.z += near
    flashLight.color.set(GOLD)
    flashLight.intensity = intensity
  }

  /** k runs from 0 to 1. Sparks stream into the hands, lightning plays around them and the sky darkens. */
  function chargeBeam(fighter, hands, k) {
    storm = Math.max(storm, easeOut(k * 1.4))
    showBall(fighter, hands, 0.08 + k * k * 0.75 + Math.sin(show.clock * 60) * 0.04)
    shine(hands, Math.max(flashLight.intensity, k * 26), 2.6)
    feel.shakeBy(k * 0.13)
    if (!show.paused)
      for (let i = 0; i < 3; i++) {
        const a = random(TAU)
        const d = random(3.4, 1.5)
        const from = V3(hands.x + Math.cos(a) * d, hands.y + Math.sin(a) * d, hands.z + random(1, -1))
        spark(from, hands.clone().sub(from).multiplyScalar(3.2), GOLD, 0.26, 0.3, 0, 0)
      }
    if (Math.random() < 0.3) bolt(hands, 0.8 * k)
  }

  /** Two beams meet between the fighters until one gives way. */
  const beamsMeet = () =>
    Object.values(fighters).every(({ event }) => event?.move === 'fondue' && event.result !== 'stuffed')

  function beamEnd({ event, face }, rival, hands, q) {
    if (beamsMeet() && q < 0.62) return hands.clone().lerp(jointAt(rival, 'h1'), 0.5 + Math.sin(show.clock * 9) * 0.04)
    if (TOUCH.includes(event.result)) return V3(rival.pos.x, rival.pos.y + 2, rival.pos.z)
    return hands.clone().setX(hands.x + face * TILE * 7)
  }

  /** The beam of a fighter, from a point to where it ends. q runs from 0 to 1 while it is out. */
  function fireBeam(fighter, from, end, q) {
    const { beamU, beam, beamCore, beamOut, beamHead } = BEAM[fighter.side]
    const way = end(q).clone().sub(from)
    const length = way.length() * easeOut(q * 9)
    const swell = Math.sin(clamp(q * 1.15 + 0.12) * Math.PI) ** 0.5
    const width = swell * 0.72 * (1 + Math.sin(show.clock * 55) * 0.07) * (1 + fighter.power * 0.05)
    storm = 1 - easeOut((q - 0.7) / 0.3)
    way.normalize()
    beam.visible = beamHead.visible = true
    beam.position.copy(from)
    beam.quaternion.setFromUnitVectors(FWD, way)
    beamCore.scale.set(length, width * 0.5, width * 0.5)
    beamOut.scale.set(length, width * 1.15, width * 1.15)
    beamU.a.value = clamp((1 - q) * 5)
    beamHead.position.copy(from).addScaledVector(way, length)
    beamHead.scale.setScalar(width * 1.45)
    showBall(fighter, from, width * 0.8)
    shine(beamHead.position, 60, 4)
    if (!calm) {
      feel.shake = Math.max(feel.shake, 0.38)
      feel.speedLines = Math.max(feel.speedLines, 0.55)
      feel.punch = Math.max(feel.punch, 0.3)
    }
    if (show.paused) return
    const { x, z } = beamHead.position
    burst(beamHead.position, 3, [GOLD, '#ff9f1c', '#fff'], 12)
    if (Math.random() < 0.5) debris(V3(x, 0.1, z), 2, 7)
  }

  return { hideBeams, playKi }
}
