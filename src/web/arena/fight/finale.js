import { holdPose } from '../fighters/keyframes.js'
import { message } from '../lib/dom.js'
import { glow, toon, wheel } from '../lib/materials.js'
import { V3, clamp, easeOut, lerp, random } from '../lib/math.js'
import { GOLD, SIDES, calm, tileX } from '../lib/ring.js'
import { VUV, clockU } from '../lib/shaders.js'
import * as THREE from '../vendor/three.js'

const LANDS = 1.5 // seconds until the Big Cheese is down
const PARTS = 64 // of the dragon

/** The end of a match: the Big Cheese comes down for the winner while a dragon circles overhead. */
export function createFinale({
  show,
  feel,
  fighters,
  sound,
  stage,
  sparkles,
  flashes,
  rubble,
  props,
  bodies,
  gear,
  ki,
}) {
  const { burst, spark } = sparkles
  const { ring, orb } = flashes
  const bigCheese = wheel(2.1, 0.9)
  const dragon = buildDragon()
  const rays = buildRays()
  const pieces = [bigCheese, dragon, rays]
  let boomed = false
  stage.scene.add(...pieces)
  showFinale(false)

  function showFinale(on) {
    boomed = false
    for (const piece of pieces) piece.visible = on
  }

  function playFinale(dt) {
    const { t, clock, match } = show
    const landed = t > LANDS
    rays.material.uniforms.a.value = 0.5 * easeOut((t - LANDS) / 0.8)
    feel.dark = lerp(feel.dark, 0.75, clamp(dt * 3))
    stage.skyU.dark.value = feel.dark
    ki.hideBeams()
    flyDragon()
    bigCheese.position.set(0, t < LANDS ? lerp(24, 7, (t / LANDS) ** 2) : 7 + Math.sin(clock * 1.6) * 0.18, 0)
    bigCheese.rotation.set(0.15, Math.sin(clock * 0.7) * 0.7, clock * 0.25)
    for (const side of SIDES) takePlace(fighters[side], match.winner, dt)
    bodies.drawBodies(dt)
    if (landed && !boomed) boom()
    if (landed && !calm && !show.paused && Math.random() < dt * 40) confetti(match.winner)
    if (!landed) return message('')
    feel.cheer = Math.max(feel.cheer, 0.8)
    const wedges = `${match.a.cheese} : ${match.b.cheese} · ${match.reason}`
    if (match.winner) message(fighters[match.winner].name, `wins THE BIG CHEESE · ${wedges}`)
    else message('Cheese shared', `Half a wheel each · ${wedges}`)
  }

  /** The winner stands below the cheese. The loser stands aside with a crumb, and after a tie both cheer. */
  function takePlace(fighter, winner, dt) {
    const left = fighter.side === 'a'
    const won = !winner || winner === fighter.side
    const x = tileX(winner ? (won ? 6 : 8.7) : left ? 4.9 : 7.1)
    const pose = won ? (winner ? 'win' : 'win2') : 'sad'
    fighter.pos.set(x, 0, 0)
    if (winner) fighter.yaw = won ? -0.35 : Math.PI
    else fighter.yaw = left ? 0 : Math.PI
    Object.assign(fighter, { planted: true, reach: 0, floorClock: null })
    fighter.zone.visible = fighter.shield.visible = false
    fighter.group.visible = true
    fighter.golden = lerp(fighter.golden, won ? 1 : 0, clamp(dt * 4))
    holdPose(fighter, pose, 0.4, 'calm', 0, [0, Math.sin(show.clock * 3) * 1.6], dt)
    gear.surround(fighter, dt, won ? 0.95 : 0.05)
    if (!won && show.t > LANDS) props.wedge(V3(x - 1.3, 0.25, 0.5), 0.6, 0.4)
  }

  function boom() {
    const at = V3(0, 6, 0)
    boomed = true
    burst(at, 280, [GOLD, '#ff9f1c', '#fff'], 20, { life: 1.8 })
    orb(at, GOLD, 10, 1)
    ring(at, '#fff', 14, { life: 1 })
    ring(at, GOLD, 18, { flat: true, life: 1.2 })
    rubble.debris(V3(), 50, 11)
    if (!calm) Object.assign(feel, { shake: 1.1, flash: 0.9 })
    feel.cheer = 3
    sound.play('impact', { move: 'fondue', h: 1, side: 'a' })
    sound.play('win')
    sound.play('cheer')
  }

  function confetti(winner) {
    const from = V3(random(12, -12), 11, random(3, -5))
    const speed = V3(random(1, -1), -2, 0)
    const colors = [GOLD, '#ff9f1c', fighters[winner || 'a'].color]
    spark(from, speed, colors[Math.floor(Math.random() * 3)], 0.4, 4, -0.6, 0.3)
  }

  /** Every part follows the same way through the sky, a little later than the one before it. */
  function flyDragon() {
    const head = show.clock * 0.42
    const wayAt = (q, radius) => V3(Math.cos(q) * radius, 8.4 + Math.sin(q * 2.1) * 2.6, -8 + Math.sin(q) * 5.5)
    dragon.children.forEach((part, i, all) => {
      const q = head - i * 0.062
      part.position.copy(wayAt(q, 11 + Math.sin(q * 0.7) * 2))
      if (i) part.lookAt(all[i - 1].position)
    })
    dragon.children[0].lookAt(wayAt(head + 0.062, 11))
  }

  return { showFinale, playFinale }
}

function buildDragon() {
  const dragon = new THREE.Group()
  const scales = toon('#ffcf33', { emissive: '#c26a00', emissiveIntensity: 0.8 })
  for (let i = 0; i < PARTS; i++) {
    const r = 1.15 * Math.sin(Math.min(1, ((PARTS - i) / PARTS) * 1.5 + 0.06) * 1.57)
    const part = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), scales)
    if (i % 2 === 0) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(r * 0.4, r * 1.4, 5), toon('#ff7a1a'))
      spine.position.y = r * 1.2
      part.add(spine)
    }
    dragon.add(part)
  }
  const head = dragon.children[0]
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.7, 8), scales)
  jaw.rotation.x = Math.PI / 2
  jaw.position.z = 1.5
  head.add(jaw)
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.4, 6), toon('#fff2d0'))
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), glow('#ff2a1a', 5))
    const whisker = new THREE.Mesh(new THREE.ConeGeometry(0.06, 3.4, 5), toon('#fff2d0'))
    horn.position.set(side * 0.6, 1.2, -0.7)
    horn.rotation.x = -0.8
    eye.position.set(side * 0.62, 0.5, 1)
    whisker.position.set(side * 1.3, -0.1, 1.6)
    whisker.rotation.z = -side * 1.2
    head.add(horn, eye, whisker)
  }
  return dragon
}

/** Golden light behind the cheese. */
function buildRays() {
  const material = new THREE.ShaderMaterial({
    uniforms: { t: clockU, a: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: VUV,
    fragmentShader:
      'varying vec2 vUv;uniform float t,a;void main(){vec2 p=vUv-.5;float r=length(p)*2.,k=pow(.5+.5*sin(atan(p.y,p.x)*14.+t*.6),3.);gl_FragColor=vec4(vec3(1.,.66,.14)*k*smoothstep(1.,.05,r)*a,1.);}',
  })
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), material)
  rays.position.set(0, 6, -7)
  return rays
}
