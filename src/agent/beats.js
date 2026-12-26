/**
 * A beat in one line, for example:
 * 13 x1.5 | you A2 else > uppercut C2 hit 18 worn | opponent parry B1, crowd 8 | hp 64:12 | distance 2
 */
export function beatLine({ beat, heat, you, opponent }) {
  const lanes = Math.abs(you.z - opponent.z)
  const fliers = [you.air && 'you', opponent.air && 'opponent'].filter(Boolean)
  return [
    `${beat}${heat ? ` x${heat}` : ''}`,
    `you ${deed(you)}`,
    `opponent ${deed(opponent)}`,
    `hp ${you.hp}:${opponent.hp}`,
    `distance ${Math.abs(you.x - opponent.x)}${lanes ? `, lane_gap ${lanes}` : ''}`,
    ...(fliers.length ? [`in the air: ${fliers.join(', ')}`] : []),
  ].join(' | ')
}

/** The exits of a gate have numbers from 0, but people count from 1. */
export const exitName = exit => (exit === 'else' ? 'else' : `test ${Number(exit) + 1}`)

/** Only a gate has seen something. */
export const isPassedGate = stop => Boolean(stop.saw)

function deed({ move, at_cell, result, dmg, boo, calc, path = [] }) {
  const way = path.filter(isPassedGate).map(({ at, exit }) => `${at} ${exitName(exit)}`)
  const weak = [calc?.by.wear && 'worn', calc?.by.late && 'late']
  const words = [move, move === 'scrap' ? 'START' : at_cell, result, dmg || null, ...weak]
  return (way.length ? `${way.join(', ')} > ` : '') + words.filter(Boolean).join(' ') + (boo ? `, crowd ${boo}` : '')
}
