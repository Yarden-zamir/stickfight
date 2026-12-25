import { makeBoard } from '../../board.js'
import { KIND, icon, title } from '../../rules.js'
import { $, esc } from '../lib/dom.js'
import { SIDES } from '../lib/ring.js'

export function createBoards({ fighters, show, cards, texts, sound }) {
  const { art, rulebook, card } = cards
  const { moveName } = texts

  const hasBoard = round => ['a', 'b'].some(s => round.decks[s].some(c => c.at)) || !!round.beats[0]?.a.path

  function dealBoards(round) {
    if (!hasBoard(round)) {
      show.boards = null
      return dealOldDecks(round)
    }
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

  function dealOldDecks(round) {
    for (const side of SIDES) {
      const n = round.decks[side].length
      $('d' + side).innerHTML =
        `<h2><span>${esc(fighters[side].name)}</span><span>${n} card${n === 1 ? '' : 's'}</span></h2><div class="grid">${round.decks[side].map((c, i) => card(c, i, c.round === round.round ? 'new' : '')).join('') || '<p>No cards yet.</p>'}</div>`
      $('c' + side).innerHTML =
        `<div class="hand">${round.decks[side].map((c, i) => `<i class="k-${KIND[c.move] || 'move'}" data-i="${i}" data-t="card">${art(c.move)}</i>`).join('')}</div><div class="play"></div>`
    }
  }

  /** The place next to the small board where the played card lies. */
  const playSlot = side => $('c' + side).querySelector('.play')

  /** Matches from before the boards: lights up the played card. With boards only the end of a round clears them. */
  function markCard(side, event) {
    if (show.boards) {
      if (!event) {
        $('c' + side).querySelector('.play').innerHTML = ''
        show.boards[side]?.forEach(n => n.paint())
      }
      return
    }
    const d = $('d' + side)
    const c = $('c' + side)
    const i = event?.card
    document.querySelectorAll(`#d${side} .hot,#c${side} .hot`).forEach(x => x.classList.remove('hot'))
    const slot = c.querySelector('.play')
    if (!slot) return
    if (!event) return (slot.innerHTML = '')
    if (i != null) {
      const x = d.querySelector(`[data-i="${i}"]`)
      x?.classList.add('hot')
      if (x) x.parentElement.scrollTop = x.offsetTop - x.parentElement.offsetTop - 60
      c.querySelector(`.hand [data-i="${i}"]`)?.classList.add('hot')
    }
    const src = i == null ? null : show.round.decks[side][i]
    slot.innerHTML = src
      ? card(
          event.via
            ? { ...src, move: event.move, when: [`after ${title(src.move)}`], then: null, else: null, name: '' }
            : src,
          i,
          'show' + (event.via ? ' via' : ''),
        )
      : `<div class="cd k-${event.move === 'stunned' ? 'guard' : 'move'} show none"><header><b>${title(event.move)}</b></header>${art(event.move === 'stunned' ? 'kneel' : event.move)}<div class="if"><span class="any">${event.move === 'stunned' ? 'loses this beat' : 'no card fits'}</span></div></div>`
    if (event.via)
      slot.insertAdjacentHTML(
        'afterbegin',
        `<div class="combo ${event.via === 'then' ? 'y' : 'n'}">${event.via === 'then' ? 'COMBO!' : 'PLAN B'}</div>`,
      )
  }

  /** Where the spark waits: the card of the last beat that was not lost to a stun, and whether that move worked. */
  function sparkAt(side, index = show.beatIndex) {
    const b = show.round.beats
    for (let k = index - 1; k >= 0; k--) {
      const e = b[k][side]
      if (e.move === 'stunned') continue
      const p = b[index]?.[side].path?.[0]
      return [e.card, p?.card === e.card && e.card != null ? p.exit !== 'miss' : true]
    }
    return [null, true]
  }

  /** Why the spark came back to START, in a few words. */
  function whyNoMove(side, event) {
    const why = (event.path || []).filter(q => q.why)
    const deck = show.round.decks[side]
    if (!why.length) return 'no move on this way'
    const q = why.find(q => /stamina/.test(q.why)) || why[0]
    const n = title(deck[q.card].move)
    if (/stamina/.test(q.why)) return `too tired for ${n}`
    if (/guarded/.test(q.why)) return 'no guard twice in a row'
    if (/uses/.test(q.why)) return `${n} is used up`
    if (/lane/.test(q.why)) return `no free lane to ${n}`
    return 'already flying'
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

  return { dealBoards, markCard, showBestCards, whyNoMove, options, tell, playSlot }
}
