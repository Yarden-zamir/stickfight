// The new cards of an agent, before the engine sees them.
import { BadCard, cleanCards } from '../engine/index.js'

const withoutRound = card => {
  if (typeof card !== 'object' || card === null || Array.isArray(card)) return card
  const { round, ...rest } = card // the boards in an answer have it, and agents copy cards from there
  return rest
}

/** Checked cards. The BadCard names every wrong card at once, so that one look is enough to repair them all. */
export function readHand(cards, round) {
  const plain = Array.isArray(cards) ? cards.map(withoutRound) : cards
  try {
    return cleanCards(plain, round)
  } catch (error) {
    if (!(error instanceof BadCard) || !Array.isArray(plain)) throw error
    const wrong = plain.map((card, i) => problem(card, i, round)).filter(Boolean)
    throw wrong.length > 1 ? new BadCard(wrong.join('; ')) : error
  }
}

function problem(card, index, round) {
  try {
    cleanCards([card], round)
    return null
  } catch (error) {
    return error.message.replace(/^card 1/, `card ${index + 1}`)
  }
}
