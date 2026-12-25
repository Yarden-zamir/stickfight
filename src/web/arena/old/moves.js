// Two moves that the engine dropped. An old match teaches them to the tables of the arena.
import { POSES } from '../../figure/poses.js'
import { NAMES } from '../../rulebook/index.js'
import { STEPS } from '../fighters/travel.js'
import { HOPS, POWER_UPS } from '../lib/ring.js'
import { STALLING } from '../screen/remarks.js'

export function learnOldMoves({ choreography }) {
  const { MOVES } = choreography
  // rest was charge under another name
  NAMES.rest = NAMES.charge
  POSES.rest = POSES.charge
  MOVES.rest = MOVES.charge
  POWER_UPS.add('rest')
  STALLING.rest = ['Nap time is over!']
  // retreat was a dodge on foot
  NAMES.retreat = 'RETREAT'
  POSES.retreat = POSES.dodge
  MOVES.retreat = MOVES.dodge
  STEPS.retreat = STEPS.dodge
  HOPS.add('retreat')
  STALLING.retreat = ['Wrong way!']
}
