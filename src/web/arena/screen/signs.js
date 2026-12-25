import { keep } from '../lib/dom.js'

/** What a newcomer reads beside a sign, and under a banner. Everybody else knows it, and can still open its card. */
const WORDS = {
  power: 'power',
  heat: 'damage',
  crowd: 'stalling',
  meltdown: 'All damage grows with every beat',
  overtime: 'The strongest blows of the round',
}

/** Explains a sign during the first round in which this browser shows it. */
export function createSigns({ show }) {
  let known = {}
  try {
    known = JSON.parse(keep('signs')) ?? {}
  } catch {}

  function word(sign) {
    const round = `${show.match.match}/${show.roundIndex}`
    if (!known[sign]) {
      known[sign] = round
      keep('signs', JSON.stringify(known))
    }
    return known[sign] === round ? WORDS[sign] : ''
  }

  return { word }
}
