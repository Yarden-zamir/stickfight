import { V3, clamp, hot, lerp, random } from '../lib/math.js'
import { GOLD, RX, SIDES, calm, otherSide } from '../lib/ring.js'

export function createSurroundings({ show, sparkles, feel, fighters, stage }) {
  const { spark } = sparkles
  const { maps, edge, crowd, scene, floodU, flood } = stage

  /** The place around the fight: the crowd, whatever moves in the arena, the weather and the flood of the meltdown. */
  function updateSurroundings(dt) {
    updateCrowd(dt)
    const w = show.sceneIndex()
    if (w === 5 && !calm && Math.random() < dt * 24)
      spark(V3(random(3, -3), 30, -76), V3(random(5, -5), random(15, 7), 0), '#ff8a1a', 2.6, 2.4, -9, 0.2)
    const st = { cheer: clamp(feel.cheer, 0, 1.4), heat: show.heat(), focus: (fighters.a.pos.x + fighters.b.pos.x) / 2 }
    maps.all[w]?.alive.forEach(fn => fn(show.clock, st, dt))
    edge.color.copy(
      hot(feel.flood > 0.3 ? '#ff5a1a' : EDGE_COLORS[w], 1.25 + feel.flood * (1.2 + Math.sin(show.clock * 6) * 0.5)),
    )
    if (!calm) weather(w, dt)
    floodIn(w, dt)
  }

  function updateCrowd(dt) {
    const fighting = show.phase === 'beat' || show.phase === 'route'
    for (const side of SIDES) {
      feel.temper[side] = lerp(feel.temper[side], fighting ? (fighters[side].mood?.level || 0) / 3 : 0, clamp(dt * 6))
      feel.fans[side] *= Math.exp(-1.5 * dt)
    }
    const over = show.phase === 'outro' || show.phase === 'end'
    const won = show.phase === 'end' ? show.match.winner : over ? show.round.winner : null
    if (over && won) feel.fans[won] = Math.max(feel.fans[won], 0.9)
    crowd.update(dt, show.clock, {
      cheer: clamp(feel.cheer, 0, 1.4),
      fans: feel.fans,
      mad: feel.temper,
      at: { a: fighters.a.pos.x, b: fighters.b.pos.x },
      focus: (fighters.a.pos.x + fighters.b.pos.x) / 2,
      hot: show.heat() > 1,
      tone: scene.fog.color,
      sad: over && won ? otherSide(won) : null,
    })
  }

  const EDGE_COLORS = [GOLD, '#3fd0ff', '#ff5a4d', '#7dffa6', '#b9a4ff', '#ff8a1a']

  /** One kind of weather per arena: dust, petals, fireflies, shooting stars. */
  function weather(w, dt) {
    if (w === 0 && Math.random() < dt * 7)
      spark(
        V3(random(12, -12), random(6, 1), random(2, -8)),
        V3(random(0.4, -0.4), random(0.3, -0.1), 0),
        '#ffce8a',
        0.1,
        4,
        0,
        0.2,
      )
    if (w === 2 && Math.random() < dt * 11)
      spark(
        V3(random(20, -16), 9, random(4, -13)),
        V3(-random(1.8, 0.8), -random(1.5, 0.8), random(0.5, -0.5)),
        '#ff9ec2',
        0.2,
        7,
        0,
        0,
      )
    if (w === 3 && Math.random() < dt * 6)
      spark(
        V3(random(16, -16), random(5, 0.6), random(1, -13)),
        V3(random(0.7, -0.7), random(0.6, -0.3), 0),
        '#eaff9a',
        0.26,
        3.6,
        0,
        0.1,
      )
    if (w === 4 && Math.random() < dt * 0.35)
      spark(V3(random(40, 0), 34, -85), V3(-34, -11, 0), '#ffffff', 2, 1.5, 0, 0)
  }

  /** During the meltdown hot fondue rises around the ring. */
  function floodIn(w, dt) {
    feel.flood = lerp(feel.flood, show.heat() > 1 ? 1 : 0, clamp(dt * 1.1))
    floodU.a.value = feel.flood
    flood.visible = feel.flood > 0.02
    if (feel.flood > 0.4 && !calm && Math.random() < dt * 26) {
      const side = Math.random() < 0.5 ? -1 : 1
      spark(
        V3(side * random(13, RX + 0.3), 0.1, random(4, -5)),
        V3(0, random(4.5, 2), 0),
        '#ffb02e',
        0.34,
        1.3,
        -3,
        0.3,
      )
    }
    if (w === 5 && !calm && Math.random() < dt * 14)
      spark(V3(random(14, -14), 0, random(4, -7)), V3(random(0.6, -0.6), random(2, 0.8), 0), '#ff7a1a', 0.16, 3, 0, 0)
  }

  const drainFlood = () => (feel.flood = 0)

  return { drainFlood, updateSurroundings }
}
