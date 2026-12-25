/**
 * A beat in one line, for example:
 * 13 x1.5 | you uppercut C2 hit 36 | opponent parry B1, crowd 8 | hp 64:12 | distance 2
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

function deed({ move, at_cell, result, dmg, boo }) {
  const words = [move, move === 'scrap' ? 'START' : at_cell, result, dmg || null]
  return words.filter(Boolean).join(' ') + (boo ? `, crowd ${boo}` : '')
}
