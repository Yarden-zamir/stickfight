import { SPAN, beamEnds, sec } from '../fight/score.js'
import { THROW_TIME, isMelee } from '../lib/ring.js'
import { TWIST, blowPose, getUpPose, painPose } from './poses.js'
import { strikeStart } from './travel.js'

const PUNCH_BACK = [0, 0, -30, 40, -30, 40, 0, 0, 0, 0, 0, 0, 0]

/**
 * Which pose a fighter takes at this moment, as
 * [pose, seconds to get there, how it moves, turn of the shoulders, extra angles, id].
 * A new id starts a new movement, also into the same pose.
 */
export function createChoreography({ show, travels }) {
  const { stillStriking } = travels

  function choosePose(fighter) {
    const { phase, t } = show
    const { event, floor } = fighter
    const rest = [
      fighter.pos.y > 1.2 ? 'hover' : 'idle',
      0.26,
      'calm',
      0,
      fighter.stance,
      'rest' + (fighter.stanceN || 0),
    ]

    if (phase === 'intro') return t < 2.7 ? ['face', 0.3, 'calm', 0] : ['idle', 0.16, 'snap', 0]
    if (phase === 'beat' && event?.move === 'stunned' && !fighter.hit) return comeTo(floor)
    if (fighter.floorClock != null) return getUpPose(fighter)
    if (phase === 'route' && fighter.stunned) return [floor || 'down', 0.1, 'calm', 0]
    if (phase === 'outro') return afterRound(fighter) ?? rest
    if (phase !== 'beat' || !event) return rest
    if (fighter.hit && !stillStriking(fighter)) return takeHit(fighter) ?? rest
    return (isMelee(event.move) ? strike(fighter) : MOVES[event.move]?.(fighter)) ?? rest
  }

  /** Knocked down on the beat before: this one goes into getting up. */
  function comeTo(floor) {
    const { t } = show
    if (t < 0.05) return [floor || 'down', 0.1, 'calm', 0]
    if (t < 0.13) return [floor === 'plant' ? 'kneel' : 'situp', 0.11, 'calm', 0]
    return t < 0.2 ? ['kneel', 0.1, 'calm', 0] : ['dizzy', 0.13, 'calm', 0]
  }

  function afterRound(fighter) {
    const { winner, ko } = show.round
    if (!winner || (!ko && show.t < 1.5)) return null
    if (winner === fighter.side) return ['win', 0.22, 'snap', 0]
    return ko ? [fighter.floor || 'down', 0.2, 'fall', 0] : ['sad', 0.5, 'calm', 0]
  }

  /** On the receiving end. How a body falls also decides how it lies: fighter.floor. */
  function takeHit(fighter) {
    const { hit, fall } = fighter
    const age = show.t - hit.t
    const [pain, turn, extra] = painPose(hit)
    const struck = [pain, 0.001, 'snap', turn, extra, 'h' + hit.i]
    const land = floor => (fighter.floor = floor)

    if (hit.kind === 'boo')
      return age < sec(0.2) ? ['gut', 0.08, 'snap', 0, null, 'b'] : [land('plant'), 0.15, 'fall', 0]
    if (hit.move === 'fondue') {
      if (fall && age > sec(0.24)) return [land('plant'), 0.16, 'fall', 0]
      return age < sec(0.3) ? ['burn', 0.05, 'snap', hit.side * 22, null, 'x' + hit.i] : null
    }
    if (fall?.launch) {
      if (age < sec(0.04)) return struck
      if (age <= THROW_TIME - sec(0.06)) return [pain === 'chin' ? 'launch' : 'fly', 0.1, 'snap', 0]
      land(pain === 'chin' ? 'sprawl' : 'down')
      return ['flop', 0.1, 'strike', 0]
    }
    if (fall) {
      if (age < sec(0.13)) return struck
      if (pain === 'trip') {
        land('down')
        return ['flop', 0.12, 'fall', 0]
      }
      return age > sec(0.28) ? [land('plant'), 0.15, 'fall', 0] : ['kneel', 0.16, 'calm', 0]
    }
    if (pain === 'trip') {
      // feet gone, a short fall, caught on bent knees
      if (age < sec(0.17)) return struck
      return age < sec(0.32) ? ['crouch', 0.1, 'fall', 0] : null
    }
    return age < sec(hit.last ? 0.2 : 0.3) ? struck : null
  }

  /** Wind-up, crossing, contact after contact, and back. */
  function strike(fighter) {
    const { event, blows, hitTime } = fighter
    const { move } = event
    const { t } = show
    const [windUp] = TWIST[move] || [0]
    const lands = event.result === 'hit'
    if (event.result === 'stuffed') return t < 0.3 ? [move + '0', 0.14, 'snap', windUp] : null
    if (t < strikeStart(fighter)) return [move + '0', 0.13, 'snap', windUp]

    const lasting = move === 'sweep' ? 0.06 : move === 'kick' ? 0.1 : 0.15
    const index = blows.findIndex(blow => t < blow.t + sec(blow.last ? lasting : 0.045))
    const blow = blows[index]
    if (!blow) {
      if (move === 'sweep' && t < hitTime + sec(0.26)) return ['crouch', 0.09, 'snap', 0] // the leg snaps back under the body
      return move === 'grab' && lands && t < hitTime + sec(0.42) ? ['toss', 0.15, 'calm', 0] : null
    }
    if (move === 'grab' && lands && t > blow.t + sec(0.03)) return ['toss', 0.15, 'calm', 0]

    const [name, turn] = blowPose(blow)
    const lead = sec(move === 'kick' ? 0.1 : blow.of > 1 && !blow.last ? 0.038 : 0.05)
    if (t >= blow.t) return [name, 0.001, 'exact', turn, null, 'c' + blow.i]
    if (t >= blow.t - lead) return [name, lead * SPAN, 'strike', turn, null, 'c' + blow.i]
    if (index) {
      // fists come back between punches; the last one winds up again
      const back = blow.last ? 'jab0' : blow.limb === 'h2' ? 'jab' : 'jab2'
      return [back, 0.06, 'snap', turn * (blow.last ? -0.9 : -0.4), PUNCH_BACK, 'w' + blow.i]
    }
    const leaps = fighter.from.distanceTo(fighter.contactAt) > 1.3 || event.dive
    if (!leaps) return [move + '0', 0.1, 'snap', windUp]
    return move === 'kick' || move === 'jump_kick'
      ? [move + '0', 0.06, 'snap', windUp]
      : ['lunge', 0.05, 'snap', windUp * 0.6]
  }

  /** Two poses, one after the other: the first until `change`, the second until `end`. */
  const inTurn = (change, first, end, second) => (show.t < change ? first : show.t < end ? second : null)
  const slip = () => inTurn(0.24, ['sidestep', 0.07, 'snap', 0], 0.46, ['parry1', 0.1, 'snap', 0])
  const powerUp = () => inTurn(0.1, ['charge0', 0.12, 'snap', 0], show.score.end - 0.06, ['charge', 0.09, 'snap', 0])

  const MOVES = {
    fly: () => inTurn(0.12, ['fly0', 0.1, 'snap', 0], 0.4, ['rise', 0.1, 'snap', 0]),
    dash: () => inTurn(0.1, ['fly0', 0.08, 'snap', 0], 0.1 + sec(0.2), ['dash', 0.05, 'snap', 0]),
    sidestep: () => inTurn(0.07, ['crouch', 0.06, 'snap', 0], 0.07 + sec(0.2), ['sidestep', 0.07, 'snap', 0]),
    dodge: slip,
    charge: powerUp,
    nibble: () => inTurn(0.08, ['crouch', 0.06, 'snap', 0], show.score.end - 0.04, ['nibble', 0.12, 'snap', 0]),

    block({ pains }) {
      const held = pains.findLast(pain => pain.kind === 'block' && pain.t <= show.t)
      if (held && show.t < held.t + sec(0.26)) return ['brace', 0.001, 'snap', 6 + held.side * 14, null, 'g' + held.i]
      return show.t < show.score.last + 0.1 ? ['block', 0.1, 'snap', 10] : null
    },

    parry({ blows: [answer] }) {
      if (answer && show.t >= answer.t - sec(0.05))
        return show.t < answer.t + sec(0.24) ? ['cross', 0.05, 'strike', -50, null, 'c0'] : null
      return show.t < show.score.last + 0.06 ? ['parry1', 0.1, 'snap', TWIST.parry[0]] : null
    },

    cheese_throw({ event, blows }) {
      if (event.result === 'stuffed') return null
      const leaves = blow => blow.t - sec(0.18)
      const next = blows.find(blow => show.t < leaves(blow))
      if (next) return ['cheese_throw0', next.i ? 0.06 : 0.14, 'snap', TWIST.cheese_throw[0], null, 'w' + next.i]
      if (show.t >= blows.at(-1).t + 0.04) return null
      const { i } = blows.findLast(blow => show.t >= leaves(blow))
      return [i % 2 ? 'cheese_throw2' : 'cheese_throw', 0.05, 'snap', 30, null, 'c' + i]
    },

    fondue(fighter) {
      const { event, hitTime } = fighter
      const [windUp, release] = TWIST.fondue
      if (event.result === 'stuffed') return show.t < 0.3 ? ['fondue0', 0.18, 'snap', windUp] : null
      return inTurn(hitTime - sec(0.05), ['fondue0', 0.2, 'snap', windUp], beamEnds(fighter), [
        'fondue',
        0.05,
        'strike',
        release,
      ])
    },
  }

  return { choosePose, MOVES }
}
