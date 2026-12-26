// Matches from before the rules of today. They only exist in the archive, and no more of them will come.
// 1: fighters had stamina, and some matches had cards in a hand instead of a board. 2: boards, still with stamina.
// adapt() brings them into the shape of today. What has to look different is in the other files of this folder.
import { title } from '../../rulebook/index.js'
import { SIDES } from '../lib/ring.js'

const TODAY = 3 // version 4 only made the gate free, which changes nothing in a fight
const REAL_ATTACKS = ['hit', 'blocked', 'parried', 'dodged', 'stuffed', 'parry', 'slipped']
const SECOND_WIND = { word: 'SECOND WIND', tag: '+2 stamina', about: 'stamina' }

/** match.old is only there for an old match: { cells: cards lie on a board, power: fighters have power, moods: the engine told them }. */
export function adapt(match) {
  if (match.rules >= TODAY) return match
  const events = match.rounds.flatMap(round => round.beats.flatMap(beat => [beat.a, beat.b]))
  const old = {
    cells: events.some(event => event.path),
    power: events.some(event => event.power !== undefined),
    moods: !events.length || events.some(event => event.stall),
  }
  // The first START card gave stamina back when it landed. match.start says so where it was changed.
  const secondWind = match.rules !== 2 && !match.start
  return { ...match, old, rounds: match.rounds.map(round => adaptRound(round, { old, secondWind })) }
}

function adaptRound(round, { old, secondWind }) {
  const beats = round.beats.map(beat => ({ ...beat, a: { ...beat.a }, b: { ...beat.b } }))
  beats.forEach((beat, index) => {
    for (const side of SIDES) {
      const event = beat[side]
      event.power ??= 0
      event.tired = event.st <= 1 && !event.stunned
      if (event.move === 'jump_kick') event.leaps = true
      if (secondWind && event.move === 'scrap' && event.result === 'hit') event.bonus = SECOND_WIND
      if (event.path) explainPath(event, round.decks[side])
      if (!old.moods) Object.assign(event, moodOf(beats, index, side))
    }
  })
  return { ...round, beats }
}

/** The way of the spark also failed for lack of stamina, and that counts as the reason to come back to START. */
function explainPath(event, deck) {
  const tooTired = event.path.find(step => /stamina/.test(step.why))
  if (tooTired) event.reason = `too tired for ${title(deck[tooTired.card].move)}`
  event.path = event.path.map(step => (step.why ? { ...step, why: step.why.replace(/, had.*/, '') } : step))
}

/** The engine did not tell how cross the crowd was. It forgave two passive beats in a row, and none at the end. */
function moodOf(beats, index, side) {
  let stall = 0
  for (let i = index; i >= 0; i--) {
    const { move, result } = beats[i][side]
    if (move === 'stunned') continue
    if (REAL_ATTACKS.includes(result)) break
    stall++
  }
  return { stall, patience: index > 10 ? 0 : 2 }
}
