// The board on screen: the shared pipe board, plus cells that can be chosen, marks for trouble, and a spark that
// shows the way.
import { START, exits, isGate } from '../../engine/index.js'
import { makeBoard } from '../board.js'
import { esc } from '../rulebook/index.js'
import { art } from '../rulebook/art.js'
import { nameOf } from './question.js'
import { cardName, kindOf, waysOut } from './panel.js'
import { ARROW, short, title } from './words.js'

const STEP = 330 // milliseconds from card to card
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const marks = lost =>
  lost
    ? `<span class="mark"><span class="roomy">never reached</span><span class="slim" aria-hidden="true">!</span></span>`
    : ''

function face(card, i, state) {
  const cls = `bc k-${kindOf(card)} ${state.fresh ? 'fresh' : ''} ${state.lost ? 'lost' : ''}`
  if (isGate(card))
    return `<div class="${cls}" data-i="${i}">${card.name ? `<b>${esc(card.name)}</b>` : ''}<span class="brs0">${exits(
      card,
    )
      .map(
        ([way, go]) =>
          `<span class="w${way}"><u>${way === 'else' ? 'E' : way + 1}</u><span class="roomy">${way === 'else' ? 'else' : esc(nameOf(card.if[way].test))}</span><s>${ARROW[go]}</s></span>`,
      )
      .join('')}</span>${marks(state.lost)}</div>`
  return `<div class="${cls}" data-i="${i}"><b><span class="slim">${short(card.move)}</span><span class="roomy">${esc(card.name || title(card.move))}</span></b>${art(card.move)}${marks(state.lost)}</div>`
}

/**
 * `draft` gives the words for the ways out, `insight` is the analysis of `cards`. `mine` is false for the board of the
 * rival, and a board that is not `live` is only for looking.
 */
export function drawBoard(host, { cards, draft, insight, round, pick, next, live, mine }) {
  const box = document.createElement('div')
  host.replaceChildren(box)
  const lost = new Set(insight.idle)
  const board = makeBoard(box, cards, {
    start: `<b>START</b>${art('scrap')}`,
    html: (card, i) =>
      face(card, i, {
        fresh: mine && card.round === round,
        lost: lost.has(i),
      }),
  })
  // The shared board explains itself with hover cards. Here every word stands on the panel instead.
  for (const element of box.querySelectorAll('[data-t]')) element.removeAttribute('data-t')
  box.querySelector('.start').removeAttribute('tabindex')
  box.querySelector('.start').setAttribute('aria-hidden', 'true')
  box.setAttribute('role', 'group')
  box.setAttribute('aria-label', mine ? 'Your board, 4 columns and 3 rows' : "The rival's board, 4 columns and 3 rows")
  const focusable = pick || next || START
  for (const cell of box.querySelectorAll('.cell')) {
    const { at } = cell.dataset
    const i = insight.top.get(at)
    const card = cards[i]
    const words = card
      ? `${at}, ${cardName(card)}${card.round === round && mine ? ', new' : ''}. ${waysOut(draft, card)}${lost.has(i) ? '. The spark never gets here' : ''}`
      : `${at}, empty${at === START ? '. The spark enters here' : ''}`
    cell.setAttribute('aria-label', words)
    cell.setAttribute('role', live ? 'button' : 'img')
    if (!live) continue
    cell.tabIndex = at === focusable ? 0 : -1
    cell.dataset.f = `cell-${at}`
    cell.classList.toggle('pick', at === pick)
    cell.classList.toggle('hint', at === next && !card)
    cell.classList.toggle('mine', card?.round === round)
    cell.setAttribute('aria-pressed', at === pick)
    if (!card) cell.querySelector('em').textContent = at === next ? '+' : at
  }
  board.paint({ near: { cards: new Set(), pipes: insight.pipes }, pipes: new Set(insight.pipes.has('s') ? ['s'] : []) })

  let timer = 0
  /** Sends the spark along the pipes once. At a gate it takes another way on every visit. */
  function trace(beats = 9) {
    clearTimeout(timer)
    if (calm.matches || insight.empty) return
    const visits = new Map()
    let at = insight.top.get(START)
    box.classList.add('tracing')
    let left = beats
    const step = () => {
      if (!box.isConnected) return
      if (!left--) return board.go(board.home)
      board.go(board.mid(at))
      const ways = exits(cards[at])
      const n = visits.get(at) || 0
      visits.set(at, n + 1)
      const way = ways[n % ways.length][0]
      const to = board.next(at, way)
      const wasGate = isGate(cards[at])
      at = to ?? insight.top.get(START)
      timer = setTimeout(
        to === undefined && !wasGate ? () => (board.go(board.home), (timer = setTimeout(step, STEP))) : step,
        wasGate ? STEP * 0.6 : STEP,
      )
    }
    timer = setTimeout(step, 120)
  }
  return { trace, stop: () => clearTimeout(timer) }
}
