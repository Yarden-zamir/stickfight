// A spark runs through the pipes of a board. A gate tests up to three things in order and sends the spark on at once.
// A move is played, takes the beat, and the spark waits there. The next beat it leaves through `out`, or through `miss`
// when the move did not work. A pipe to an empty cell or off the board leads back to START.
import { START } from './constants.js'
import { isGate, neighbours } from './board.js'
import { holds, parseCondition } from './conditions.js'

/** The top cards of a board, ready to run through: every pipe is a link to the next card, or null. */
function connect(cards) {
  const top = new Map()
  cards.forEach((card, index) => top.set(card.at, { index, card }))
  for (const node of top.values()) {
    const { card } = node
    const link = side => top.get(neighbours(card.at)[side]) ?? null
    if (isGate(card)) {
      node.gate = true
      node.branches = card.if.map(({ test, go }) => ({ condition: parseCondition(test), next: link(go) }))
      node.otherwise = link(card.else)
    } else {
      node.move = card.move
      node.out = link(card.out)
      node.failExit = card.miss ? 'miss' : 'out'
      node.miss = card.miss ? link(card.miss) : node.out
    }
  }
  return top.get(START) ?? null
}

export class Spark {
  constructor(cards) {
    this.start = connect(cards)
    this.waiting = null // the card that was played last
    this.visits = new Map()
  }

  /**
   * Runs to the next move. `whyNot(move)` says why a move is impossible right now, or null, and `view` is what the
   * gates look at. Returns `{ move, card, path }`. The path lists every card passed and the exit taken, where the card
   * null is START. `could` is added on request: every card that this beat might have played, whatever the gates decide.
   */
  run({ worked, view, whyNot, explain }) {
    const path = []
    const entry = this.leave(worked, path)
    const played = this.follow(entry, path, view, whyNot)
    this.waiting = played
    const choice = { move: played ? played.move : 'scrap', card: played ? played.index : null, path }
    if (explain) choice.could = possible(entry, this.start, whyNot)
    return choice
  }

  leave(worked, path) {
    const from = this.waiting
    if (!from) return null
    path.push({ card: from.index, exit: worked ? 'out' : from.failExit })
    return worked ? from.out : from.miss
  }

  /** The card to play, or null when the whole route has no playable move. A beat visits every card at most once. */
  follow(entry, path, view, whyNot) {
    const seen = new Set()
    let node = entry
    let restarted = false
    for (;;) {
      if (!node && !restarted) {
        restarted = true
        path.push({ card: null })
        node = this.start
      }
      if (!node || seen.has(node)) break
      seen.add(node)
      if (node.gate) {
        node = this.pass(node, path, view)
      } else {
        const why = whyNot(node.move)
        if (!why) {
          path.push({ card: node.index, exit: null })
          return node
        }
        path.push({ card: node.index, exit: node.failExit, why })
        node = node.miss
      }
    }
    if (path.at(-1).card !== null) path.push({ card: null }) // back to START, whose own card is the scrap
    return null
  }

  pass(gate, path, view) {
    const visits = this.visits.get(gate) ?? 0
    this.visits.set(gate, visits + 1)
    view.visits = visits
    const saw = {}
    for (const [exit, { condition, next }] of gate.branches.entries()) {
      for (const field of condition.fields) saw[field] = view[field]
      if (holds(condition, view)) {
        path.push({ card: gate.index, exit, saw })
        return next
      }
    }
    path.push({ card: gate.index, exit: 'else', saw })
    return gate.otherwise
  }
}

/** Every card that a beat might play from here, in order. null stands for the scrap on START and comes last. */
function possible(entry, start, whyNot) {
  const found = new Set()
  const explore = (node, seen, restarted) => {
    if (!node && !restarted) return explore(start, seen, true)
    if (!node || seen.includes(node)) return found.add(null)
    if (!node.gate && !whyNot(node.move)) return found.add(node.index)
    const exits = node.gate ? [...node.branches.map(branch => branch.next), node.otherwise] : [node.miss]
    for (const next of new Set(exits)) explore(next, [...seen, node], restarted)
  }
  explore(entry, [], false)
  const cards = [...found].filter(card => card !== null).sort((a, b) => a - b)
  return found.has(null) ? [...cards, null] : cards
}
