// What the last round taught one seat, as numbers and in words. The shape is `round_result` in llms.txt.
const other = seat => (seat === 'a' ? 'b' : 'a')
const isGate = card => Object.hasOwn(card, 'if')
const label = card => `${card.at} ${card.move ?? 'gate'}`
const list = (cards, text) => cards.map(text).join(', ')

/** The first of the cards with the highest value, like most people would pick it. */
const top = (cards, value) => cards.reduce((best, card) => (value(card) > value(best) ? card : best), cards[0])

/** What each visible card of one seat did in a round, oldest cell first. */
export function cardReport({ beats, decks }, seat) {
  const visible = new Map() // the top card of every cell, by its number on the board
  const cells = new Map()
  decks[seat].forEach((card, number) => cells.set(card.at, number))
  for (const number of cells.values()) visible.set(number, blank(decks[seat][number]))

  for (const beat of beats) {
    const mine = beat[seat]
    const theirs = beat[other(seat)]
    for (const stop of mine.path ?? []) {
      const card = visible.get(stop.card)
      if (card?.gate) {
        card.passed++
        card.exits[stop.exit] = (card.exits[stop.exit] ?? 0) + 1
      } else if (card && stop.why) card.skipped++
    }
    const played = visible.get(mine.card)
    if (!played) continue
    played.played++
    if (mine.worked) played.worked++
    played.damage += mine.dmg
    played.taken += theirs.dmg + (mine.boo ?? 0)
  }
  return [...visible.values()]
}

function blank(card) {
  const { at, round, move } = card
  return isGate(card)
    ? { at, round, gate: true, passed: 0, exits: {} }
    : { at, round, move, played: 0, worked: 0, damage: 0, taken: 0, skipped: 0 }
}

/** The beat on which the final leader took the lead for good. */
function decidedOn(beats, seat) {
  const lead = beats.map(beat => Math.sign(beat[seat].hp - beat[other(seat)].hp))
  return lead.findLastIndex(sign => sign !== lead.at(-1)) + 2
}

function notesOn(round, seat, cards, theirCards) {
  const { beats, beyond, winner } = round
  const moves = cards.filter(card => card.move)
  const threats = theirCards.filter(card => card.move)
  const [me, rival] = seat === 'a' ? [0, 1] : [1, 0]
  const count = test => beats.filter(beat => test(beat[seat])).length
  const notes = []

  if (beyond) {
    const verdict = winner ? 'The one hit less far wins the round.' : 'That is a draw.'
    notes.push(`Double knockout: you were hit ${beyond[me]} below zero, they ${beyond[rival]}. ${verdict}`)
  }
  const best = top(moves, card => card.damage)
  if (best?.damage) notes.push(`Your best: ${label(best)} dealt ${best.damage} damage in ${best.played} plays.`)
  const worst = top(moves, card => card.taken - card.damage)
  if (worst && worst.taken > worst.damage)
    notes.push(`Your most costly: ${label(worst)} dealt ${worst.damage} and took ${worst.taken}.`)
  const threat = top(threats, card => card.damage)
  if (threat?.damage)
    notes.push(`Their biggest threat: ${label(threat)} dealt ${threat.damage} damage in ${threat.played} plays.`)

  const idle = cards.filter(card => !(card.played ?? card.passed))
  if (idle.length) notes.push(`The spark never used: ${list(idle, label)}.`)
  const tired = moves.filter(card => card.skipped)
  if (tired.length) {
    const which = list(tired, card => `${label(card)} (${card.skipped}x)`)
    notes.push(`Passed through because they were impossible at that moment: ${which}.`)
  }
  const stuck = cards.filter(card => card.gate && card.passed > 2 && Object.keys(card.exits).length === 1)
  if (stuck.length) {
    const which = list(stuck, card => `${label(card)} (${Object.keys(card.exits)[0]})`)
    notes.push(`These gates always chose the same exit: ${which}.`)
  }

  const scraps = count(event => event.move === 'scrap')
  if (scraps)
    notes.push(
      `No playable move on the route on ${scraps} of ${beats.length} beats, so you played the scrap on START. The path of those beats says why each card was passed.`,
    )
  const stunned = count(event => event.move === 'stunned')
  if (stunned) notes.push(`You lost ${stunned} beats to stuns.`)
  const boos = beats.reduce((sum, beat) => sum + (beat[seat].boo ?? 0), 0)
  if (boos) notes.push(`The crowd took ${boos} HP from you for stalling.`)
  return notes
}

/** What the last round of a match taught this seat, or null before the first round is over. */
export function report(match, seat) {
  const round = match.rounds.at(-1)
  if (!round) return null
  const rival = other(seat)
  const [me, them] = seat === 'a' ? [0, 1] : [1, 0]
  const yours = cardReport(round, seat)
  const theirs = cardReport(round, rival)
  return {
    round: round.round,
    result: round.winner ? (round.winner === seat ? 'won' : 'lost') : 'draw',
    ko: round.ko,
    wedges: round.winner ? round.prize + round.bonus : 0,
    score: { you: round.cheese[seat], opponent: round.cheese[rival] },
    your_hp: round.hp[me],
    opponent_hp: round.hp[them],
    damage_dealt: round.dealt[me],
    damage_taken: round.dealt[them],
    beats: round.beats.length,
    decided_on_beat: decidedOn(round.beats, seat),
    your_cards: yours,
    opponent_cards: theirs,
    opponent_added: round.decks[rival].filter(card => card.round === round.round),
    notes: notesOn(round, seat, yours, theirs),
  }
}
