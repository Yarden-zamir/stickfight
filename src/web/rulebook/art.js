import { jointsOf } from '../figure/joints.js'
import { POSES, poseAngles } from '../figure/poses.js'

/** A few strokes that say what the pose alone does not. */
const MARKS = {
  cheese_throw: '<path d="M44-52l16-7v12zM58-36l12-5v9z"/>',
  fondue: '<path d="M38-58L90-72v36L38-46z"/>',
  block: '<path d="M34-88q22 40 0 80" class="o"/>',
  parry: '<path d="M36-84q20 36 0 70M46-78q16 30 0 58" class="o"/>',
  fly: '<path d="M-26 4v-26M0 10v-20M26 4v-26" class="o"/>',
  dash: '<path d="M-80-50h40M-86-34h40M-78-18h34" class="o"/>',
  sidestep: '<path d="M-38 4q38 18 76 0m-10-8l10 8-12 7" class="o"/>',
  charge: '<path d="M-44 0q-16-50 10-98 0 30 34 -8 34 38 34 8 26 48 10 98" class="o"/>',
  dodge: '<path d="M-58-70l12 12M-64-40h16M-58-10l12-12" class="o"/>',
  nibble: '<path d="M22-68l20-9v15z"/>',
  uppercut: '<path d="M34-20q14-50 0-88" class="o"/>',
  kick: '<path d="M10-24q50 0 58-46" class="o"/>',
  sweep: '<path d="M-20 6q50 10 80-6" class="o"/>',
}
const POSE_OF = { fly: 'rise' } // where the pose has another name than the move
const drawn = {}

/** The drawing on a card: the fighter's own strike pose, by the same skeleton as in the arena. */
export function art(move) {
  drawn[move] ??= draw(move)
  return drawn[move]
}

function draw(move) {
  const pose = POSE_OF[move] || move
  const joints = jointsOf(poseAngles(POSES[pose] ? pose : 'idle'))
  const at = name => [(joints[name].x * 24).toFixed(1), (-joints[name].y * 24).toFixed(1)]
  const line = (...names) => `<polyline points="${names.map(name => at(name).join()).join(' ')}"/>`
  const [x, y] = at('head').map(Number)
  const body = [
    line('hip', 'mid', 'neck'),
    line('sh2', 'e2', 'h2'),
    line('hp2', 'k2', 'f2'),
    line('sh1', 'e1', 'h1'),
    line('hp1', 'k1', 'f1'),
  ].join('')
  const hair = `<path class="h" d="M${x - 9} ${y - 2}l-7-13 8 5 0-14 7 11 7-13 1 15 9-6-6 15z"/>`
  return `<svg viewBox="-62 -112 124 122" aria-hidden="true"><g class="m">${MARKS[move] || ''}</g><g class="s">${body}</g>${hair}<circle cx="${x}" cy="${y}" r="9"/></svg>`
}
