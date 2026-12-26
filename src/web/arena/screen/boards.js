import { makeBoard } from '../../board.js'
import { KIND, icon, title } from '../../rulebook/index.js'
import { $, esc } from '../lib/dom.js'
import { SIDES } from '../lib/ring.js'

export function createBoards({ fighters, show, cards, texts, old }) {
  const { art, rulebook, card } = cards
  const { moveName } = texts

  function dealBoards(round) {
    show.boards = null
    if (show.match.old?.cells === false) return old.dealHands(round)
    show.boards = { a: [], b: [] }
    for (const side of SIDES) {
      $('d' + side).innerHTML =
        `<h2><span>${esc(fighters[side].name)}</span><span class="could" id="q${side}" data-t="next"></span></h2><div class="scroll"><div class="full"></div></div>`
      $('c' + side).innerHTML =
        '<div class="hand small"></div><div class="next" data-t="next" id="k' +
        side +
        '"></div><div class="play"></div>'
      show.boards[side] = [
        makeBoard($('d' + side).querySelector('.full'), round.decks[side], {
          start: `<b>START</b>${art('scrap')}${rulebook.stats('scrap')}`,
          html: (c, i) => card(c, i, c.round === round.round ? 'new' : ''),
        }),
        makeBoard($('c' + side).querySelector('.small'), round.decks[side], {
          mini: true,
          start: art('scrap'),
          html: (c, i) =>
            c.if
              ? `<i class="gate" data-i="${i}" data-t="card">${icon('gate')}</i>`
              : `<i class="k-${KIND[c.move]}" data-i="${i}" data-t="card">${art(c.move)}</i>`,
        }),
      ]
    }
  }

  /** The place next to the small board where the played card lies. */
  const playSlot = side => $('c' + side).querySelector('.play')

  /** Nobody plays a card any more in this round. */
  function clearCard(side) {
    if (!show.boards) return void (show.match.old && old.clearCard(side)) // or the match ended before its first round
    playSlot(side).innerHTML = ''
    for (const board of show.boards[side]) board.paint()
  }

  /** Where the spark waits: the card of the last beat that was not lost to a stun, and whether that move worked. */
  function sparkAt(side, index = show.beatIndex) {
    const b = show.round.beats
    for (let k = index - 1; k >= 0; k--) {
      const e = b[k][side]
      if (e.move === 'stunned' || e.puppet) continue
      const p = b[index]?.[side].path?.[0]
      return [e.card, p?.card === e.card && e.card != null ? p.exit !== 'miss' : true]
    }
    return [null, true]
  }

  /** Why the spark came back to START, in a few words. */
  function whyNoMove(side, event) {
    const blocked = event.path?.find(step => step.why)
    if (event.reason) return event.reason
    if (!blocked) return 'no move on this way'
    const name = title(show.round.decks[side][blocked.card].move)
    if (/guarded/.test(blocked.why)) return 'no guard twice in a row'
    if (/uses/.test(blocked.why)) return `${name} is used up`
    return /lane/.test(blocked.why) ? `no free lane to ${name}` : 'already flying'
  }

  /** Every move that a beat could bring, before the gates decide. from is where the spark waits. */
  function options(side, index) {
    const [from, worked] = sparkAt(side, index)
    const { could } = show.round.beats[index][side]
    const near = show.boards[side][0].reach(from, worked, could)
    const deck = show.round.decks[side]
    const names = (could || [...near.cards]).map(i => moveName(i == null ? 'scrap' : deck[i].move))
    return {
      from,
      near,
      text: [...new Set(names)].join(' or ') || moveName('scrap'),
      start: (!could || could.includes(null)) && 'near',
    }
  }

  /** The line above a hand of cards and above the big board. */
  const tell = (side, html) => {
    for (const id of ['q', 'k']) {
      const el = $(id + side)
      if (el && el.dataset.h !== html) {
        el.dataset.h = html
        el.innerHTML = html
      }
    }
  }

  /** Round result: the card that did the most damage for each side. */
  function showBestCards(round) {
    if (show.boards)
      for (const side of SIDES) {
        tell(side, 'Round result')
        show.boards[side].forEach(n => n.paint())
      }
    for (const side of SIDES) {
      const sum = round.decks[side].map(() => 0)
      round.beats.forEach(b => {
        if (b[side].card != null) sum[b[side].card] += b[side].dmg
      })
      const top = Math.max(0, ...sum)
      const i = sum.indexOf(top)
      const slot = playSlot(side)
      if (slot && top)
        slot.innerHTML = `<div class="combo y">BEST CARD −${top}</div>` + card(round.decks[side][i], i, 'show')
    }
  }

  return { dealBoards, clearCard, showBestCards, whyNoMove, options, tell, playSlot }
}
