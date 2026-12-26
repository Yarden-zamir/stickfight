// Turns "if this, play that, otherwise play the other" into cards: where the gate goes, where both moves lie, and how
// the pipes run. It uses cards that lie there already before it lays new ones.
import { START, exits, isGate, neighbours } from '../../engine/index.js'

const SIDES = ['right', 'down', 'up', 'left']
// What it costs to lay a move somewhere. The cheapest plan wins.
const EMPTY = 1
const COVER = 5
const REPLACE = 9 // a card that the player has just laid is meant to be there
const COVER_START = 20 // the first card of the board matters most
const FEEDS = 2 // a card that already leads into the gate can come after it, but that makes a short loop

const beside = (cell, side) => neighbours(cell)[side]

/** The cells where a gate would come next: empty ones that pipes lead to, or else every card that the spark reaches. */
function doors(draft) {
  if (!draft.top(START)) return [START]
  const reached = [START]
  const empty = []
  for (const at of reached)
    for (const [, go] of exits(draft.top(at))) {
      const cell = beside(at, go)
      if (!cell) continue
      const list = draft.top(cell) ? reached : empty
      if (!list.includes(cell)) list.push(cell)
    }
  return empty.length ? empty : [...reached.slice(1), START]
}

/** What it takes to have `move` on this cell: `{ cost, card }`, and no card if it lies there already. */
function spot(draft, cell, move, gateAt) {
  const there = draft.top(cell)
  const feeds = there && exits(there).some(([, go]) => beside(cell, go) === gateAt) ? FEEDS : 0
  if (there && !isGate(there) && there.move === move) return { cost: feeds }
  if (!there) return { cost: EMPTY, lay: true }
  const own = draft.find(cell)
  const cost = cell === START ? COVER_START : own ? REPLACE : COVER
  return { cost: cost + feeds, lay: !own || isGate(there), covers: true }
}

/** A way out that ends at START, so the next beat begins anew. A covered card hands over its own ways. */
function waysFrom(draft, at, busy) {
  const old = draft.top(at)
  if (old && !isGate(old)) return { out: old.out, ...(old.miss && { miss: old.miss }) }
  const free = SIDES.find(side => {
    const cell = beside(at, side)
    return !cell || (!draft.top(cell) && !busy.includes(cell))
  })
  return { out: free ?? 'left' }
}

/**
 * `{ cards, at, yes, no, news }` or `{ problem }`. `cards` are what has to be laid, `news` how many of them are moves,
 * `yes` and `no` are `{ at, move, lies }`. `replaces` are the cells where a new card of the player goes, `covers` those
 * with a locked card. Without `at` it looks for the best cell itself.
 */
export function planGate(draft, { at, test, yes, no }) {
  let best = null
  let needs = Infinity
  for (const cell of at ? [at] : doors(draft)) {
    const here = draft.find(cell)
    const room = draft.left + (here && !isGate(here) ? 1 : 0)
    for (const goYes of SIDES)
      for (const goNo of SIDES) {
        const [cellYes, cellNo] = [beside(cell, goYes), beside(cell, goNo)]
        if (goYes === goNo || !cellYes || !cellNo) continue
        const one = spot(draft, cellYes, yes, cell)
        const two = spot(draft, cellNo, no, cell)
        const news = (one.lay ? 1 : 0) + (two.lay ? 1 : 0)
        needs = Math.min(needs, news)
        const cost = one.cost + two.cost + (draft.find(cell) ? REPLACE : draft.top(cell) ? COVER : 0)
        if (news > room || (best && best.cost <= cost)) continue
        best = { cost, news, cell, goYes, goNo, cellYes, cellNo, one, two }
      }
  }
  if (!best) {
    if (needs === Infinity) return { problem: 'There is no room for a gate here.' }
    return {
      problem: `This needs ${needs} new ${needs === 1 ? 'card' : 'cards'}, and you have ${draft.left || 'none'} left. Choose a move that already lies on your board, or take a card back.`,
    }
  }
  const { cell, goYes, goNo, cellYes, cellNo, one, two, news } = best
  const busy = [cell, cellYes, cellNo]
  const cards = [{ at: cell, if: [{ test, go: goYes }], else: goNo }]
  const changed = where => where.lay || where.covers
  if (changed(one)) cards.push({ at: cellYes, move: yes, ...waysFrom(draft, cellYes, busy) })
  if (changed(two)) cards.push({ at: cellNo, move: no, ...waysFrom(draft, cellNo, busy) })
  const lost = [cell, ...[one, two].flatMap((spot, i) => (changed(spot) ? [i ? cellNo : cellYes] : []))]
  return {
    cards,
    news,
    replaces: lost.filter(where => draft.find(where)),
    covers: lost.filter(where => !draft.find(where) && draft.below(where)),
    at: cell,
    yes: { at: cellYes, move: yes, lies: !changed(one) },
    no: { at: cellNo, move: no, lies: !changed(two) },
  }
}
