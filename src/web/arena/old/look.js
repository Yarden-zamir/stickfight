// What an old match shows that no match of today has: stamina, and cards in a hand instead of a board.
import { KIND, icon, title } from '../../rulebook/index.js'
import { $, esc } from '../lib/dom.js'
import { SIDES } from '../lib/ring.js'

const FULL_AT_START = 4
/** Steps of the damage calculation that are gone. */
const FACTORS = {
  antiair: ['air', 'air', 'flier', 'Catches a '],
  dive: ['dive', 'dive', 'Dive', '', ' from the air'],
}

/** Every function here is only called when show.match.old is set. */
export function createOldLook({ show, fighters, cards, sound }) {
  const { rulebook, art, card } = cards

  /** Stamina after the last beat that is over. */
  const stamina = side => fighters[side].last?.st ?? FULL_AT_START

  const drawStamina = side => $('ki' + side).style.setProperty('--n', stamina(side) * 10 + '%')

  const staminaChip = side =>
    show.match.old.power ? `<span data-t="f:my_stamina">${icon('stamina')}${stamina(side)}</span>` : ''

  const staminaNow = (side, rival) => ({ 'f:my_stamina': stamina(side), 'f:opp_stamina': stamina(rival) })

  /** The conditions of a card in a hand. "after" is not one: it names the card that a combo followed. */
  const condition = text => (text.startsWith('after ') ? `<span>${esc(text)}</span>` : rulebook.drawCondition(text))
  const conditions = list => list.map(condition).join('')

  function drawCard(c, i, cls, header) {
    const next = (move, kind, sign) => (move ? `<div class="ch ${kind}">${sign} ${title(move)}</div>` : '')
    const when = c.when?.length ? conditions(c.when) : '<span class="any">always</span>'
    return `<div class="cd k-${KIND[c.move] || 'move'} ${cls}" data-i="${i}" data-t="card">${header}${art(c.move)}<div class="if">${when}</div>${next(c.then, 'y', '✓')}${next(c.else, 'n', '✗')}<footer>${c.name ? esc(c.name) : ''}<u>R${c.round}</u></footer></div>`
  }

  const explainCard = ({ when }, moveCard, foot) => ({
    ...moveCard,
    html: moveCard.html + (when?.length ? `<div class="big">${conditions(when)}</div>` : '') + foot,
  })

  function dealHands(round) {
    for (const side of SIDES) {
      const deck = round.decks[side]
      const all = deck.map((c, i) => card(c, i, c.round === round.round ? 'new' : '')).join('')
      const small = deck.map(
        ({ move }, i) => `<i class="k-${KIND[move] || 'move'}" data-i="${i}" data-t="card">${art(move)}</i>`,
      )
      $('d' + side).innerHTML =
        `<h2><span>${esc(fighters[side].name)}</span><span>${deck.length} card${deck.length === 1 ? '' : 's'}</span></h2><div class="grid">${all || '<p>No cards yet.</p>'}</div>`
      $('c' + side).innerHTML = `<div class="hand">${small.join('')}</div><div class="play"></div>`
    }
  }

  function clearCard(side) {
    document.querySelectorAll(`#d${side} .hot,#c${side} .hot`).forEach(lit => lit.classList.remove('hot'))
    const slot = $('c' + side).querySelector('.play')
    if (slot) slot.innerHTML = '' // a match that ended before its first round never had one
  }

  /** Lights up the played card in the hand and in the deck, and lays it on the table. */
  function playCard(side, event) {
    const { card: index, move, via } = event
    clearCard(side)
    if (index != null) {
      const inDeck = $('d' + side).querySelector(`[data-i="${index}"]`)
      inDeck?.classList.add('hot')
      if (inDeck) inDeck.parentElement.scrollTop = inDeck.offsetTop - inDeck.parentElement.offsetTop - 60
      $('c' + side)
        .querySelector(`.hand [data-i="${index}"]`)
        ?.classList.add('hot')
    }
    let played = index == null ? null : show.round.decks[side][index]
    if (via) played = { ...played, move, when: [`after ${title(played.move)}`], then: null, else: null, name: '' }
    const slot = $('c' + side).querySelector('.play')
    slot.innerHTML = played ? card(played, index, via ? 'show via' : 'show') : noCard(move)
    if (!via) return
    const combo = via === 'then'
    slot.insertAdjacentHTML(
      'afterbegin',
      `<div class="combo ${combo ? 'y' : 'n'}">${combo ? 'COMBO!' : 'PLAN B'}</div>`,
    )
    if (combo) sound.play('chain')
  }

  function noCard(move) {
    const down = move === 'stunned'
    return `<div class="cd k-${down ? 'guard' : 'move'} show none"><header><b>${title(move)}</b></header>${art(down ? 'kneel' : move)}<div class="if"><span class="any">${down ? 'loses this beat' : 'no card fits'}</span></div></div>`
  }

  /** Steps between power and wear, as [icon, key, word that has a card, before it, after it, value]. */
  const factors = by =>
    Object.keys(FACTORS)
      .filter(key => by[key])
      .map(key => {
        const [symbol, word, text, before = '', after = ''] = FACTORS[key]
        return [symbol, word, text, before, after, by[key]]
      })

  const noCalculation = (move, name) =>
    `<p>${move} by ${name}. This match is older than the damage breakdown, so only the total was kept.</p>`

  return {
    drawStamina,
    staminaChip,
    staminaNow,
    drawCard,
    explainCard,
    dealHands,
    playCard,
    clearCard,
    factors,
    noCalculation,
  }
}
