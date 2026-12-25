import { DIVE } from './constants.js'
import { isAttack } from './fighter.js'

const MELEE = ['scrap', 'jab', 'sweep', 'kick', 'jump_kick', 'uppercut', 'grab']
const isMelee = move => MELEE.includes(move)

const distance = ([a, b]) => Math.abs(a.me.x - b.me.x)

/** Moves both fighters at the same time: back, sideways and up, into the lane of the rival, and forward. */
export function moveFighters(turns) {
  const before = distance(turns)
  for (const turn of turns) if (turn.rule.step < 0) turn.me.back(-turn.rule.step)
  changeLanes(turns)
  for (const turn of turns) {
    turn.dives = turn.me.air && isAttack(turn.move)
    turn.steps = stepsForward(turn, before)
  }
  walk(turns)
  for (const { me, dives, event } of turns) {
    if (dives) {
      me.air = false // any attack ends the flight
      event.dive = true
    }
    event.at = me.x
  }
}

function changeLanes(turns) {
  const [a, b] = turns
  for (const turn of turns) turn.oldLane = turn.me.z
  for (const { me, rival, move } of turns) {
    if (move === 'sidestep') me.z = me.freeLane({ z: rival.oldLane })
    if (move === 'fly') me.air = true
  }
  // Whoever attacks or dashes goes for the lane where the rival stood, so a sidestep escapes this beat and no longer.
  const chases = turn => turn.move === 'dash' || isAttack(turn.move)
  if (chases(a) && chases(b) && a.oldLane !== b.oldLane) {
    a.me.z = b.me.z = 0
  } else {
    for (const turn of turns) if (chases(turn)) turn.me.z = turn.rival.oldLane
  }
}

function stepsForward({ move, rule, dives }, before) {
  if (rule.leap) return rule.leap
  if (dives && isMelee(move)) return DIVE
  if (rule.step) return Math.max(0, rule.step)
  // Nobody swings at thin air from afar: a melee attack out of range lunges one tile.
  return isMelee(move) && before > rule.range ? 1 : 0
}

/** Tile by tile, so that two fighters who both advance meet in the middle. They never share a tile. */
function walk(turns) {
  for (;;) {
    const movers = turns.filter(turn => turn.steps > 0)
    if (!movers.length || distance(turns) - 1 < movers.length) return
    for (const turn of movers) {
      turn.me.x += turn.me.face
      turn.steps--
    }
  }
}
