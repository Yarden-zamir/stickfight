import { SIDES } from '../lib/ring.js'

export function createMoods({ show, fighters }) {
  const NAMELESS = { level: 0, n: 0, limit: 3 }

  /** How cross the crowd is with a fighter after beat i. Level 1 grumbles, 2 shouts, 3 has cheese in hand: the next passive beat gets it. */
  function crowdMood(round, index, side) {
    const event = round.beats[index]?.[side]
    if (!event) return NAMELESS
    const { stall: n = 0, patience: limit = 3 } = event
    return { n, limit, level: !n ? 0 : n >= limit ? 3 : n >= 2 ? 2 : 1 }
  }

  /** Moods after beat i, and whether somebody still wears the cheese they were given. It comes off with the first real attack. */
  function updateMoods(index) {
    const round = show.round
    for (const side of SIDES) {
      const fighter = fighters[side]
      fighter.mood = crowdMood(round, index, side)
      fighter.cheesed = false
      for (let k = index; k >= 0 && crowdMood(round, k, side).n; k--)
        if (round.beats[k][side].boo) {
          fighter.cheesed = true
          break
        }
    }
  }

  return { crowdMood, updateMoods }
}
