import { MOVES } from '../../../engine/index.js'
import { V3, bell, clamp, easeInOut, hot, lerp, random } from '../lib/math.js'
import { GOLD, LANE, POWER_UPS, TILE, calm, reaches } from '../lib/ring.js'
import * as THREE from 'three'
import { jointAt } from './skeleton.js'

/** How far the lit ground of an attack goes, in tiles: its leap and its range, but not across the whole ring. */
const reachOf = ({ range, leap = 0 }) => Math.min(9, leap + range)

/** What surrounds a body: aura, shield, the zone of an attack, the mark below a flier, and cheese in all its forms. */
export function createGear({ show, stage, sparkles, props, cards }) {
  const { camera, crowd } = stage
  const { spark } = sparkles
  const { bolt, wedge } = props
  const { rulebook } = cards
  const toCamera = V3()
  const tint = new THREE.Color()

  function draw(fighter, dt) {
    const { event } = fighter
    const fighting = show.phase === 'beat' && event
    drawAura(fighter, dt)
    drawShield(fighter, fighting)
    if (!fighting) return
    if (event.move === 'stunned' && !fighter.hit) drawDizziness(fighter)
    if (event.move === 'nibble' && show.t > 0.14 && show.t < show.score.end) drawSnack(fighter)
    for (const pain of fighter.pains)
      if (pain.kind === 'boo' && show.t > pain.t - 0.3 && show.t < pain.t) drawVolley(fighter, pain)
  }

  function drawAura(fighter, dt) {
    const { event, golden, power } = fighter
    const loads = show.phase === 'beat' && event && show.t < show.score.end - 0.05
    const charging = loads && (POWER_UPS.has(event.move) || event.move === 'fondue') ? 1 : 0
    let glow = 0.2 + power * 0.06 + golden * 0.4 + charging * 0.4
    if (show.phase === 'intro') glow = 0.4
    if (fighter.hp <= 0) glow = 0
    surround(fighter, dt, glow, charging)
  }

  /** Flames and lightning for a given glow. The finale uses it directly. */
  function surround(fighter, dt, glow, charging = 0) {
    const { pos, aura, auraUniforms, golden } = fighter
    const color = fighter.color || '#fff'
    const size = 0.85 + fighter.power * 0.055 + charging * 0.3
    fighter.glow = lerp(fighter.glow, glow, clamp(dt * 6))
    auraUniforms.a.value = fighter.glow
    auraUniforms.c.value.copy(tint.set(color)).lerp(hot('#ffc21a', 1.5), golden * 0.85)
    toCamera.copy(camera.position).sub(pos).setY(0).normalize().multiplyScalar(-1.1)
    aura.position.set(pos.x + toCamera.x, 2.45 * size + pos.y, pos.z + toCamera.z)
    aura.scale.setScalar(size)
    aura.rotation.y = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z)
    aura.visible = fighter.group.visible
    if (!calm && !show.paused && Math.random() < dt * (6 + fighter.glow * 60)) {
      const from = V3(pos.x + random(0.9, -0.9), pos.y + random(0.5), pos.z + random(0.6, -0.6))
      spark(from, V3(0, random(5, 2), 0), golden > 0.5 ? GOLD : color, 0.2, 0.7, 0, 0.5)
    }
    if (golden > 0.5 && !show.paused && Math.random() < dt * 5) fighter.zap = 0.1
    fighter.zap = (fighter.zap || 0) - dt
    if (fighter.zap > 0) for (let i = 0; i < 2; i++) bolt(V3(pos.x, pos.y + 1.8, pos.z), 1.1)
    drawLandMark(fighter)
  }

  /** A line down to the ground, so that a flier's place in the ring stays clear. */
  function drawLandMark({ pos, tether, landMark }) {
    const high = pos.y > 0.7
    tether.visible = landMark.visible = high
    if (!high) return
    landMark.position.set(pos.x, 0.05, pos.z)
    tether.position.set(pos.x, pos.y / 2, pos.z)
    tether.scale.y = pos.y
  }

  function drawShield({ event, pos, shield }, fighting) {
    const parry = event?.move === 'parry'
    const guards = fighting && (parry || event.move === 'block')
    const strength = guards ? clamp(bell(show.t, 0.02, show.score.end + 0.04) * 1.6) : 0
    shield.visible = strength > 0.01
    shield.position.copy(pos)
    shield.position.y += 1.75
    shield.rotation.y = show.clock * 1.5
    shield.material.opacity = strength * (parry ? 0.22 : 0.34)
    shield.material.color.copy(hot(parry ? '#ffffff' : '#7fd4ff', 1.4))
    shield.scale.setScalar(0.86 + strength * 0.14)
  }

  /** Lights up the ground that an attack is about to cover. */
  function drawZone(fighter) {
    const { event, zone, zoneUniforms, hitTime, pos, stand, contactAt, face } = fighter
    const move = event?.move
    const rule = move === 'fondue' ? rulebook.rules.moves.fondue : MOVES[move]
    const reach = rule?.range && reachOf(rule)
    const { t } = show
    zone.visible = show.phase === 'beat' && !!reach && t < hitTime + 0.04 && event.result !== 'stuffed'
    if (!zone.visible) return
    const leap = move === 'jump_kick'
    zoneUniforms.k.value = clamp(t / hitTime)
    zoneUniforms.a.value = clamp(t / 0.07) * (t > hitTime ? 0.4 : 0.75)
    zoneUniforms.round.value = leap ? 1 : 0
    if (leap) {
      zone.position.set(contactAt.x + Math.cos(fighter.yaw) * 1.2, 0.04, contactAt.z)
      zone.scale.set(3, 3, 1)
      zone.rotation.y = 0
      return
    }
    const length = reach * TILE + 0.6
    const width = { kick: LANE * 2.7, fondue: 1.9 }[move] ?? 1.25
    const aimed = reaches(event) || move === 'fondue' || move === 'cheese_throw'
    zoneUniforms.asp.value = length / width
    zone.scale.set(length, width, 1)
    zone.rotation.y = face > 0 ? 0 : Math.PI
    zone.position.set((t < 0.2 ? pos.x : stand.x) + (face * length) / 2, 0.04, aimed ? contactAt.z : stand.z)
  }

  /** Wedges of cheese circle over a dazed head. */
  function drawDizziness(fighter) {
    const { x, y, z } = jointAt(fighter, 'head')
    for (let k = 0; k < 3; k++) {
      const a = show.clock * 5 + k * 2.1
      wedge(V3(x + Math.cos(a) * 0.7, y + 0.6, z + Math.sin(a) * 0.7), 0.42, show.clock * 3 + k)
    }
  }

  function drawSnack(fighter) {
    const { pos } = fighter
    const bite = jointAt(fighter, 'h1')
    bite.y += 0.15
    wedge(bite, 0.95 * (1 - easeInOut((show.t - 0.3) / 0.2)), 1)
    if (show.paused) return
    const a = show.clock * 14
    const at = V3(pos.x + Math.cos(a) * 1.2, pos.y + (show.t - 0.14) * 8, pos.z + Math.sin(a) * 1.2)
    spark(at, V3(0, 1, 0), '#7cf25a', 0.5, 0.5, 0)
  }

  /** A volley out of the stands, thrown by the mice that held it up. */
  function drawVolley({ pos }, { t, i, part, last }) {
    for (let k = 0; k < (last ? 5 : 3); k++) {
      const flight = 0.3 - k * 0.012
      const q = clamp((show.t - t + flight) / flight)
      const mouse = crowd.thrower(pos.x, i * 5 + k)
      mouse.busy = 1
      if (q <= 0) continue
      const arc = Math.sin(q * Math.PI) * (2.2 + mouse.k * 1.4)
      const at = V3(
        lerp(mouse.x, pos.x + (k - 1) * 0.1, q),
        lerp(mouse.y + 1.2, pos.y + (part === 'head' ? 2.7 : 1.7), q) + arc,
        lerp(mouse.z, pos.z - 0.3, q),
      )
      wedge(at, last && !k ? 1.9 : 0.85, show.clock * (9 + k) + k)
    }
  }

  return { draw, surround, drawZone }
}
