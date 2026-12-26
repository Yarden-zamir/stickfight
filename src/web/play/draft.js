// The new cards of one round while they are still being chosen: what may be laid, and a way back from every change.
import { EACH, FIRST, START, exits, isGate } from '../../engine/index.js'
import { RULES, beside } from './words.js'

const MAX_UNDO = 60
export const MAX_QUESTIONS = RULES.max_conditions
const FIRST_QUESTION = 'distance <= 2'

/**
 * `laid` are the cards of earlier rounds, `cards` a draft that was saved before.
 * `isOpen` says whether the cards may change now. Every change returns '' or the reason why it is not possible, in words for the player.
 */
export function createDraft({ round, laid = [], cards = [], onChange = () => {}, isOpen = () => true }) {
  const limit = round === 1 ? FIRST : EACH
  const past = []
  let now = structuredClone(cards)

  const find = at => now.find(card => card.at === at)
  const below = at => laid.findLast(card => card.at === at)
  const top = at => find(at) || below(at)
  const gate = () => now.find(isGate)
  const moves = () => now.filter(card => !isGate(card)).length

  function change(next) {
    if (!isOpen()) return 'Your cards are on their way.'
    if (JSON.stringify(next) === JSON.stringify(now)) return ''
    past.push(now)
    if (past.length > MAX_UNDO) past.shift()
    now = next
    onChange()
    return ''
  }
  const edit = (at, fn) => {
    if (!find(at)) return 'Cards of earlier rounds stay as they are. Lay a new one on top.'
    return change(
      now.map(card => {
        if (card.at !== at) return card
        const copy = structuredClone(card)
        fn(copy)
        return copy
      }),
    )
  }

  /** A new card takes over the ways out of the card it covers, so that a repair keeps the route. */
  function fresh(at, kind) {
    const old = top(at)
    const ways = old ? exits(old).map(([, go]) => go) : []
    if (kind !== 'gate') {
      const card = { at, move: kind, out: ways[0] || 'right' }
      if (old && !isGate(old) && old.miss) card.miss = old.miss
      return card
    }
    const yes = ways[0] || 'right'
    const no =
      ways.slice(1).find(go => go !== yes) || ['down', 'up', 'right', 'left'].find(go => go !== yes && beside(at, go))
    return { at, if: [{ test: FIRST_QUESTION, go: yes }], else: no }
  }

  return {
    round,
    limit,
    get cards() {
      return now
    },
    /** Move cards that can still be laid. The gate is extra. */
    get left() {
      return limit - moves()
    },
    /** The gate of this round, or undefined while it is still free to lay. */
    get gate() {
      return gate()
    },
    get canUndo() {
      return past.length > 0
    },
    /** The whole board as it would be fought: old cards first. */
    get board() {
      return [...laid, ...now.map(card => ({ ...card, round }))]
    },
    find,
    top,
    below,
    /** Why a card of this kind cannot go to that cell, or ''. */
    refuse(at, kind) {
      const here = find(at)
      if (kind === 'gate') {
        const other = gate()
        return other && other.at !== at ? `You get one free gate a round, and it is on ${other.at}.` : ''
      }
      if (moves() - (here && !isGate(here) ? 1 : 0) < limit) return ''
      return `All ${limit} cards of this round are laid. Take one back to lay another.`
    },
    lay(at, kind) {
      const no = this.refuse(at, kind)
      if (no) return no
      const here = find(at)
      if (here && (kind === 'gate' ? isGate(here) : here.move === kind)) return ''
      const card = fresh(at, kind)
      return change(here ? now.map(old => (old === here ? card : old)) : [...now, card])
    },
    /** Lays the gate and the moves of a plan in one step, so one undo takes them all back. */
    layPlan(cards) {
      const covered = cards.map(card => card.at)
      return change([...now.filter(card => !isGate(card) && !covered.includes(card.at)), ...cards])
    },
    /** Moves a new card to another cell. If a new card is there already, the two trade places. */
    carry(from, to) {
      if (!find(from) || from === to) return ''
      return change(
        now.map(card => (card.at === from ? { ...card, at: to } : card.at === to ? { ...card, at: from } : card)),
      )
    },
    takeBack(at) {
      return change(now.filter(card => card.at !== at))
    },
    /** Turns one way out. `go` is empty to drop the way for a miss. */
    turn(at, way, go) {
      return edit(at, card => {
        if (isGate(card) && way !== 'else') card.if[way].go = go
        else if (way === 'miss' && !go) delete card.miss
        else card[way] = go
      })
    },
    /** Turns the first way out by a quarter, clockwise. */
    spin(at) {
      const card = find(at)
      if (!card || isGate(card)) return ''
      const round = ['right', 'down', 'left', 'up']
      return this.turn(at, 'out', round[(round.indexOf(card.out) + 1) % 4])
    },
    ask(at, i, test) {
      return edit(at, card => {
        card.if[i].test = test
      })
    },
    addQuestion(at, test) {
      const card = find(at)
      if (card.if.length >= MAX_QUESTIONS) return `A gate asks at most ${MAX_QUESTIONS} questions.`
      const used = exits(card).map(([, go]) => go)
      const go = ['up', 'right', 'down', 'left'].find(side => !used.includes(side) && beside(at, side)) || 'right'
      return edit(at, copy => copy.if.push({ test, go }))
    },
    dropQuestion(at, i) {
      return edit(at, card => card.if.length > 1 && card.if.splice(i, 1))
    },
    rename(at, name) {
      return edit(at, card => {
        if (name.trim()) card.name = name.trim()
        else delete card.name
      })
    },
    undo() {
      if (!past.length || !isOpen()) return
      now = past.pop()
      onChange()
    },
    /** The cell where the next card does the most: where the pipes already lead. */
    suggest() {
      if (!top(START)) return START
      const seen = new Set([START])
      const queue = [START]
      while (queue.length) {
        const card = top(queue.shift())
        for (const [, go] of exits(card)) {
          const cell = beside(card.at, go)
          if (!cell || seen.has(cell)) continue
          if (!top(cell)) return cell
          seen.add(cell)
          queue.push(cell)
        }
      }
      return null
    },
  }
}
