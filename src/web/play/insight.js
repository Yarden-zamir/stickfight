// What a board will do, read from its pipes alone: which cards the spark can reach, which attacks come back too soon.
import { MOVES, START, exits, isGate } from '../../engine/index.js'
import { RULES, beside, count, listing, title } from './words.js'

const isGuard = card => !isGate(card) && MOVES[card.move].kind === 'guard'
/** Wear only matters for a move that deals damage. A counter does, when it works. */
const hurts = card => !isGate(card) && (MOVES[card.move].dmg > 0 || card.move === 'parry')

export function analyse(cards) {
  const top = new Map()
  cards.forEach((card, i) => top.set(card.at, i))
  const start = top.get(START)
  /** The card behind a way out. Off the board and empty cells lead back to START. */
  const behind = (i, go) => top.get(beside(cards[i].at, go)) ?? start

  /** The moves that the spark can stop at in one beat, whatever the gates decide. */
  function stops(from, seen = new Set()) {
    if (from === undefined || seen.has(from)) return new Set()
    seen.add(from)
    if (!isGate(cards[from])) return new Set([from])
    return new Set(exits(cards[from]).flatMap(([, go]) => [...stops(behind(from, go), new Set(seen))]))
  }
  const after = i => new Set(exits(cards[i]).flatMap(([, go]) => [...stops(behind(i, go))]))

  const reached = new Set()
  const pipes = new Set()
  const queue = start === undefined ? [] : [start]
  while (queue.length) {
    const i = queue.pop()
    if (reached.has(i)) continue
    reached.add(i)
    pipes.add('s')
    for (const [way, go] of exits(cards[i])) {
      pipes.add(`${i}-${way}`)
      queue.push(behind(i, go))
    }
  }

  /** The fewest beats until the same move can come again, or Infinity. */
  function comesBack(i) {
    const seen = new Set()
    let edge = after(i)
    for (let beats = 1; edge.size; beats++) {
      const next = new Set()
      for (const j of edge) {
        if (cards[j].move === cards[i].move) return beats
        if (seen.has(j)) continue
        seen.add(j)
        for (const k of after(j)) next.add(k)
      }
      edge = next
    }
    return Infinity
  }

  const tired = new Map()
  const blocked = new Map()
  for (const i of reached) {
    if (hurts(cards[i])) {
      const beats = comesBack(i)
      if (beats <= RULES.fresh) tired.set(i, beats)
    }
    if (isGuard(cards[i])) for (const j of after(i)) if (j !== i && isGuard(cards[j])) blocked.set(j, i)
  }
  const visible = [...top.values()]
  return { top, reached, pipes, tired, blocked, idle: visible.filter(i => !reached.has(i)), empty: start === undefined }
}

/** The analysis in sentences, most important first. `at` is the cell to look at. */
export function notes(cards, round) {
  const { reached, tired, blocked, idle, empty } = analyse(cards)
  const out = []
  const name = i => (isGate(cards[i]) ? 'the gate' : title(cards[i].move))
  if (empty) {
    if (cards.length)
      out.push({
        tone: 'warn',
        at: START,
        text: `The spark enters at ${START}, and that cell is empty. Until a card lies there you only play ${title('scrap')}.`,
      })
    return out
  }
  const mine = idle.filter(i => cards[i].round === round)
  // The pipes of locked cards stay, so without a new card on the way there is no pipe to turn.
  const canTurn = [...reached].some(i => cards[i].round === round)
  if (mine.length)
    out.push({
      tone: 'warn',
      at: cards[mine[0]].at,
      text: `The spark never reaches ${listing(mine.map(i => `${name(i)} on ${cards[i].at}`))}. ${canTurn ? `Turn a pipe towards ${mine.length > 1 ? 'them' : 'it'}` : 'Lay a new card over a locked one and turn its pipe this way'}.`,
    })
  if (![...reached].some(i => !isGate(cards[i])))
    out.push({
      tone: 'warn',
      at: START,
      text: `The spark finds no move behind the gate, so you only play ${title('scrap')}.`,
    })
  for (const [j, i] of blocked)
    out.push({
      tone: 'warn',
      at: cards[j].at,
      text: `${title(cards[j].move)} on ${cards[j].at} can follow ${title(cards[i].move)}. Two guards in a row do not work, so the spark skips the second.`,
    })
  if (tired.size) {
    const names = [...new Set([...tired.keys()].map(i => title(cards[i].move)))]
    const [first] = tired.keys()
    const need = `${RULES.fresh} beats of rest`
    out.push({
      tone: 'info',
      at: cards[first].at,
      text:
        round === 1
          ? `Attacks need ${need}, or they hit half as hard. A first board is too small for that, so everybody starts like this.`
          : names.length === 1
            ? `${names[0]} can come back after ${count(tired.get(first) - 1, 'beat')} of rest. It needs ${RULES.fresh}, or it hits half as hard.`
            : `${names.length > 2 ? `${names.length} kinds of attack` : listing(names)} can come back before their ${need}, and then they hit half as hard. A longer way helps.`,
    })
  }
  const old = idle.filter(i => cards[i].round !== round)
  if (old.length)
    out.push({
      tone: 'info',
      at: cards[old[0]].at,
      text: `The spark no longer reaches ${listing(old.map(i => cards[i].at))}.`,
    })
  if (!out.length) out.push({ tone: 'good', text: 'The spark can reach every card, and every attack gets its rest.' })
  return out
}
