import { dice } from '../fight/score.js'
import { SIDES, THROW_TIME, calm, otherSide } from '../lib/ring.js'

const CLOSE_MOVES = ['uppercut', 'kick', 'grab', 'jump_kick', 'scrap']
const CLOSE_SHOTS = ['shoulder', 'face']

/** Draws from [name, weight] pairs. */
function draw(pool, roll) {
  let x = roll() * pool.reduce((sum, [, weight]) => sum + weight, 0)
  for (const [name, weight] of pool) if ((x -= weight) <= 0) return name
  return 'wide'
}

/**
 * Plans the shots of one beat from its score, as a list of { t, name, hero, cut, side, r }.
 * Cuts only happen on action. The longer and closer the match, the more shots are allowed.
 * last: the first shot of the beat before and its side, so that the next one is different.
 */
export function planBeat({ show, fighters, drama, last }) {
  const roll = dice(show.match.match, show.roundIndex, show.beatIndex, 'cam')
  const { beat, score, lastBlow } = show
  const contacts = score.list
  const blow = contacts.find(contact => contact.limb && contact.kind !== 'miss')
  const lead = fighters[blow?.by ?? score.first] || fighters.a
  const big =
    contacts.find(contact => contact.launch) ||
    contacts.find(contact => contact.last && contact.total >= 18 && contact.kind === 'hit')
  const beam = fighters[SIDES.find(side => beat[side].move === 'fondue' && beat[side].result !== 'stuffed')]
  const flurry = contacts.filter(contact => contact.by === blow?.by && contact.limb).length > 2
  const changesLane = SIDES.some(side => ['sidestep', 'sweep'].includes(beat[side].move))
  const apart = Math.abs(fighters.a.pos.z - fighters.b.pos.z) > 1

  const pool = [
    ['wide', 3 - drama * 2],
    ['track', 2],
    ['low', 0.8 + drama * 2.4],
    ['shoulder', 0.5 + drama * 2],
    ['above', changesLane || apart ? 1.6 : 0.1],
    ['face', CLOSE_MOVES.includes(blow?.move) ? drama * 2 : 0],
  ].map(([name, weight]) => [name, name === last.name ? weight * 0.15 : Math.max(0, weight)])
  let first = draw(pool, roll)
  if (!blow) first = ['wide', 'track', 'above', 'low'][Math.floor(roll() * (drama > 0.4 ? 4 : 3))]
  if (beam) first = 'face'
  const side = roll() < 0.7 ? -last.side : last.side
  const close = CLOSE_SHOTS.includes(first)
  const shot = (t, name, hero, cut) => ({ t, name, hero, cut, side, r: roll() })

  let hero = beam || lead
  if (!beam && close && roll() < 0.3) hero = fighters[otherSide(lead.side)]
  const list = [shot(0, first, hero, close || first === 'above')]
  if (beam) list.push(shot(beam.hitTime - 0.035, 'beam', beam, true))
  else if (blow && close) {
    const name = flurry ? 'flurry' : drama > 0.5 && roll() < 0.5 ? 'low' : 'track'
    list.push(shot(blow.t - 0.055, name, lead, true))
  } else if (blow && flurry) list.push(shot(blow.t - 0.05, 'flurry', lead, false))
  const pelt = contacts.find(contact => contact.kind === 'boo')
  if (pelt && !blow && !beam) list.push(shot(Math.max(0.01, pelt.t - 0.32), 'pelted', fighters[pelt.to], false)) // see the volley coming
  if (big && !beam) {
    const name = big.launch ? launchShot(lastBlow, drama, roll) : 'orbit'
    list.push(shot(big.t + 0.004, name, fighters[big.to], drama > 0.25 && roll() < 0.3 + drama * 0.6))
  }
  if (lastBlow && big?.launch) list.push(shot(big.t + THROW_TIME - 0.09, 'ground', fighters[big.to], true))
  if (calm) return { list: [{ ...list[0], name: 'wide', cut: false }], side, name: first }

  let cuts = drama < 0.25 ? 1 : drama < 0.6 ? 2 : 3
  for (const planned of list) if (planned.cut && cuts-- <= 0) planned.cut = false
  return { list, side, name: first }
}

/** What to show of a body that flies. */
function launchShot(lastBlow, drama, roll) {
  if (lastBlow || (drama > 0.3 && roll() < 0.45)) return 'launch'
  if (drama > 0.55 && roll() < 0.5) return 'ground'
  return roll() < 0.5 ? 'launch' : 'orbit'
}
