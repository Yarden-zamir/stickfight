// The board on screen: the shared pipe board, plus cells that can be chosen, marks for trouble, and a spark that
// shows the way.
import { START, exits, isGate } from '../../engine/index.js'
import { makeBoard } from '../board.js'
import { icon, kindClass } from '../rulebook/index.js'
import { art } from '../rulebook/art.js'
import { cardName, laidFace, waysOut } from './panel.js'

const STEP = 330 // milliseconds from card to card
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const mark = `<span class="mark"><span class="roomy">never reached</span><span class="slim" aria-hidden="true">!</span></span>`

/** The card of the arena, without its foot: here the pipes are always bright. */
function face(card, i, { fresh, lost, mine, ways }) {
  const cls = `cd ${kindClass(card)} ${fresh ? 'fresh' : ''} ${lost ? 'lost' : ''}`
  return `<div class="${cls}" data-i="${i}" data-t="laid" data-x="${mine ? 'mine' : 'rival'}">${laidFace(card, ways)}${lost ? mark : ''}</div>`
}

/**
 * `draft` gives the words for the ways out, `insight` is the analysis of `cards`. `mine` is false for the board of the
 * rival, and a board that is not `live` is only for looking. `use` says how often the ways of a gate were taken in a try.
 */
export function drawBoard(host, { cards, draft, insight, round, pick, next, live, mine, use = new Map() }) {
  const box = document.createElement('div')
  host.replaceChildren(box)
  const lost = new Set(insight.idle)
  const board = makeBoard(box, cards, {
    start: `<b>START</b>${art('scrap')}`,
    html: (card, i) =>
      face(card, i, {
        fresh: mine && card.round === round,
        lost: lost.has(i),
        mine,
        ways: use.get(i),
      }),
  })
  // One rule card for the whole card, however small the thing under the pointer is.
  for (const inner of box.querySelectorAll('.cd [data-t], .pile')) inner.removeAttribute('data-t')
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
      ? `${at}, ${cardName(card)}${!mine ? '' : card.round === round ? ', new' : ', locked'}. ${waysOut(draft, card)}${lost.has(i) ? '. The spark never gets here' : ''}`
      : `${at}, empty${at === START ? '. The spark enters here' : ''}`
    cell.setAttribute('aria-label', words)
    cell.setAttribute('role', live ? 'button' : 'img')
    if (mine && card && card.round !== round) {
      cell.classList.add('old')
      cell.insertAdjacentHTML('beforeend', `<span class="bolt" aria-hidden="true">${icon('lock')}</span>`)
    }
    cell.classList.toggle('over', mine && card?.round === round && cards.some((c, k) => k !== i && c.at === at))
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
