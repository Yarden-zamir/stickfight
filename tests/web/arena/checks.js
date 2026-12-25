import { clockU } from '../../../src/web/arena/lib/shaders.js'
import {
  FIST,
  FOOT,
  SEGMENTS,
  SKULL,
  WIDE,
  girth,
  jointAt,
  limbCurve,
} from '../../../src/web/arena/fighters/skeleton.js'
import { SIDES } from '../../../src/web/arena/lib/ring.js'

/** A remote control for a built arena: any moment, any camera, and numbers about what is drawn. */
export function createChecks({ fighters, stage, feel, picture, hud, playback, seeking, controls, director, show }) {
  const { camera, maps } = stage
  const { render, pictureState, renderer } = picture
  const { drawHud } = hud
  const { seek, route } = seeking
  const { step } = playback
  const { pause } = controls
  const { fightLine, swing, shot } = director

  /** How deep parts sink into each other right now, in metres, measured on the drawn shapes. Used by the checks. */
  function overlaps() {
    const body = fighter => {
      const joints = fighter.joints
      const W = (n, a, b, c, soft, w) =>
        limbCurve(joints[a], joints[b], joints[c], soft).map((p, i) => ({
          n,
          u: i / SEGMENTS,
          p: fighter.rig.localToWorld(p.clone()),
          r: girth(w, i / SEGMENTS),
        }))
      const ball = (n, k, r) => ({ n, u: 1, p: fighter.rig.localToWorld(joints[k].clone()), r })
      return {
        torso: W('torso', 'hip', 'mid', 'neck', 1, WIDE.torso),
        head: [ball('head', 'head', SKULL)],
        arm1: [...W('arm1', 'sh1', 'e1', 'h1', 0.62, WIDE.arm), ball('arm1', 'h1', FIST)],
        arm2: [...W('arm2', 'sh2', 'e2', 'h2', 0.62, WIDE.arm), ball('arm2', 'h2', FIST)],
        leg1: [...W('leg1', 'hp1', 'k1', 'f1', 0.55, WIDE.leg), ball('leg1', 'f1', FOOT)],
        leg2: [...W('leg2', 'hp2', 'k2', 'f2', 0.55, WIDE.leg), ball('leg2', 'f2', FOOT)],
      }
    }
    const deep = (A, B, ua = 0, ub = 0) => {
      let m = 0
      for (const a of A)
        if (a.u >= ua) for (const b of B) if (b.u >= ub) m = Math.max(m, a.r + b.r - a.p.distanceTo(b.p))
      return +m.toFixed(3)
    }
    const out = {}
    const both = SIDES.map(side => body(fighters[side]))
    both.forEach((b, i) => {
      const o = (out[SIDES[i]] = {})
      for (const n of ['arm1', 'arm2']) {
        o[n + ' torso'] = deep(b[n], b.torso, 0.3)
        o[n + ' head'] = deep(b[n], b.head, 0.3)
        o[n + ' legs'] = Math.max(deep(b[n], b.leg1, 0.3), deep(b[n], b.leg2, 0.3))
      }
      o['arm1 arm2'] = deep(b.arm1, b.arm2, 0.3, 0.3)
      o['leg1 leg2'] = deep(b.leg1, b.leg2, 0.42, 0.42)
      o['legs torso'] = Math.max(deep(b.leg1, b.torso, 0.5), deep(b.leg2, b.torso, 0.5))
      o['legs head'] = Math.max(deep(b.leg1, b.head, 0.4), deep(b.leg2, b.head, 0.4))
    })
    out.pair = {
      cores: deep([...both[0].torso, ...both[0].head], [...both[1].torso, ...both[1].head]),
      limbs: Math.max(
        ...[
          [0, 1],
          [1, 0],
        ].flatMap(([x, y]) =>
          ['arm1', 'arm2', 'leg1', 'leg2'].map(n => deep(both[x][n], [...both[y].torso, ...both[y].head], 0.3)),
        ),
      ),
      legs: Math.max(
        ...['leg1', 'leg2'].flatMap(n => ['leg1', 'leg2'].map(q => deep(both[0][n], both[1][q], 0.3, 0.3))),
      ),
    }
    return out
  }

  /** Draws one frame from a camera of its own, without the lines and flashes of the fight. */
  function photograph(aim) {
    aim()
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const k = [feel.speedLines, feel.flash, feel.negative, feel.punch]
    feel.speedLines = feel.flash = feel.negative = feel.punch = 0
    render()
    ;[feel.speedLines, feel.flash, feel.negative, feel.punch] = k
  }

  return {
    sunk: overlaps,
    hud: drawHud,
    seek,
    route,
    pause,
    step,
    draw: render,
    /** Shows one of the events that pass by behind the fight, at k from 0 to 1. */
    event(w, e, k) {
      const D = maps.all[w].durations[e]
      const T = (e + 3 * 40) * 8 + k * D - 5.5
      for (const dt of [0, 1, 1]) maps.all[w].alive.forEach(fn => fn(T, { cheer: 0, heat: 1, focus: 0 }, dt))
      clockU.value = T
    },
    look: (p, l, fov = 38) =>
      photograph(() => {
        camera.fov = fov
        camera.position.set(...p)
        camera.lookAt(...l)
      }),
    /** The crowd without the fighters. */
    stands(side) {
      fighters.a.group.visible = fighters.b.group.visible = false
      photograph(() => {
        camera.fov = 34
        camera.position.set(...(side ? [-4, 3.4, 3] : [2, 3.2, 1.5]))
        camera.lookAt(...(side ? [16, 1.2, -4] : [1, 1.7, -9]))
      })
      fighters.a.group.visible = fighters.b.group.visible = true
    },
    /** One fighter from close by. */
    near: (s, az = 0) =>
      photograph(() => {
        const fighter = fighters[s]
        const { n, d } = fightLine()
        const c = fighter.rig.localToWorld(fighter.joints.mid.clone())
        camera.position.copy(c).addScaledVector(swing(n, d, az), 4.4)
        camera.position.y = c.y + 0.5
        camera.fov = 38
        camera.lookAt(c.x, c.y + 0.15, c.z)
      }),
    /** Both fighters straight from the side. */
    side: () =>
      photograph(() => {
        const { n, mid } = fightLine()
        camera.position.copy(mid).addScaledVector(n, 6.5).setY(2)
        camera.fov = 38
        camera.lookAt(mid.x, 1.7 + Math.max(fighters.a.pos.y, fighters.b.pos.y) * 0.5, mid.z)
      }),
    joints: s => Object.fromEntries(Object.keys(fighters[s].joints).map(k => [k, jointAt(fighters[s], k).toArray()])),
    visible(s) {
      const h = jointAt(fighters[s], 'head').project(camera)
      return h.z < 1 && Math.abs(h.x) < 0.96 && Math.abs(h.y) < 0.92
    },
    state: () => ({
      score: show.score.list,
      played: show.played,
      end: show.score.end,
      hp: SIDES.map(side => fighters[side].hp),
      shot: show.phase === 'beat' ? shot()?.name : '',
      cut: shot()?.cut,
      poses: SIDES.map(side => fighters[side].keyframe?.n),
      root: SIDES.map(side => fighters[side].pos.toArray()),
      camera: camera.position.toArray(),
      held: show.held,
      speed: show.speed,
      turns: show.turnByTurn,
      phase: show.phase,
      ri: show.roundIndex,
      bi: show.beatIndex,
      t: show.t,
      ...pictureState(),
      beats: show.round?.beats.length,
    }),
    info: () => renderer?.info.render,
  }
}
