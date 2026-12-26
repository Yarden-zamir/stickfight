// What a card looks like. The arena and the deck builder both draw it here, so a card is the same thing everywhere.
import { exits } from '../../engine/index.js'
import { art } from './art.js'
import { icon } from './icons.js'
import { KIND, esc, short, title } from './names.js'

const ARROW = { up: '↑', down: '↓', left: '←', right: '→' }

/** What stands on a way out of a gate: yes and no, or the numbers of its questions. */
export const tagOf = (gate, way) => (way === 'else' ? 'N' : gate.if.length === 1 ? 'Y' : way + 1)

const nameOf = card =>
  card.name && card.at
    ? esc(card.name)
    : `<span class="slim">${short(card.move)}</span><span class="roomy">${title(card.move)}</span>`

/** The inside of a move card. `foot` is HTML, or empty where the pipes say enough. */
export const moveFace = (card, { rulebook, foot = '' }) =>
  `<header><b>${nameOf(card)}</b>${rulebook.badge(card.move)}</header>${art(card.move)}${rulebook.stats(card.move)}${foot && `<footer>${foot}</footer>`}`

/** The inside of a gate, one row per way out. `condition(way)` is HTML. */
export const gateFace = (gate, { condition, taken }) =>
  `<header><b>${icon('gate')}${gate.name ? esc(gate.name) : '<span class="gn">Gate</span>'}</b></header><div class="brs">${exits(
    gate,
  )
    .map(
      ([way, side]) =>
        `<div class="br w${way} ${String(taken) === String(way) ? 'take' : ''}" data-b="${way}"><u>${tagOf(gate, way)}</u>${condition(way)}<s>${ARROW[side]}</s></div>`,
    )
    .join('')}</div>`

export const kindClass = card => (card.if ? 'gate' : `k-${KIND[card.move]}`)
