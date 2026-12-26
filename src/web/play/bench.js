// The test fight: a player tries the board against somebody, looks at every beat, and decides what the rival does there.
import { exits, isGate, otherSeat } from '../../engine/index.js'
import { art } from '../rulebook/art.js'
import { esc } from '../rulebook/index.js'
import { LEVELS } from './sparring.js'
import { tally } from './verdict.js'
import { HAND, KIND, count, short, title } from './words.js'

const CHOICES = ['idle', ...HAND.flatMap(group => group.moves), 'scrap']

/** How a rival is steered, for the engine. */
export function puppetOf(level, me, moves) {
  const still = level === 'still'
  if (!still && !Object.keys(moves).length) return null
  return { seat: otherSeat(me), still, moves }
}

/** How often every way of every gate was taken: a Map from the number of the card to `{ way: times }`. */
export function gateUse(round, me) {
  const use = new Map()
  for (const beat of round.beats)
    for (const { card, exit } of beat[me].path ?? []) {
      if (card === null || !isGate(round.decks[me][card])) continue
      const ways = use.get(card) ?? {}
      ways[exit] = (ways[exit] ?? 0) + 1
      use.set(card, ways)
    }
  return use
}

/** The same board with a gate that no longer asks: one for every way that it could always take. */
export const withoutQuestion = (board, gate) =>
  [...new Set(exits(gate).map(([, go]) => go))].map(go =>
    board.map(card =>
      card.at === gate.at && isGate(card) ? { ...card, if: [{ test: 'beat >= 1', go }], else: go } : card,
    ),
  )

/** What a gate did in a try. `with` and `without` are fights won with it and without its question. */
export function gateNote(gate, ways, wins) {
  const yes = gate.if.reduce((sum, _, i) => sum + (ways?.[i] ?? 0), 0)
  const no = ways?.else ?? 0
  const worth = wins ? ` You beat ${wins.with} of ${wins.of} with it, ${wins.without} without it.` : ''
  if (!yes && !no) return { tone: 'warn', text: `The spark never came to the gate on ${gate.at} in this fight.` }
  if (!yes || !no)
    return {
      tone: 'warn',
      text: `The gate on ${gate.at} always said ${yes ? 'yes' : 'no'} in this fight, so it changed nothing here.${worth}`,
    }
  return { tone: 'good', text: `The gate on ${gate.at} said yes ${yes}× and no ${no}× in this fight.${worth}` }
}

/** What to say about a test against somebody who only does what the player chose. It is no win, so it never says so. */
export function stillText(round, me, moves) {
  const foe = otherSeat(me)
  const [mine, theirs] = me === 'a' ? round.hp : [...round.hp].reverse()
  const chosen = Object.keys(moves).filter(beat => beat <= round.beats.length).length
  const who = chosen ? `With your ${count(chosen, 'choice')} for them` : 'Against somebody who stands still'
  const beats = round.beats.length
  const [best] = tally(round, me)
  const most = best ? ` ${title(best[0])} did the most, ${best[1]}.` : ''
  if (!theirs && !mine) return `${who}: you both fall on beat ${beats}.${most}`
  if (!theirs) return `${who}: they fall on beat ${beats}, and you have ${mine} health left.${most}`
  if (!mine) return `${who}: you fall on beat ${beats}. They have ${theirs} health left.`
  const dealt = round.beats.reduce((sum, beat) => sum + beat[me].dmg, 0)
  return `${who}: ${dealt} damage in ${beats} beats, and they still stand.${dealt ? most : ''}${round.beats.some(beat => beat[foe].dmg) ? ` You have ${mine} health left.` : ''}`
}

const HOW = {
  hit: 'hits',
  blocked: 'is blocked',
  parried: 'is countered',
  dodged: 'is dodged',
  whiff: 'misses',
  stuffed: 'comes too late',
  parry: 'strikes back',
  slipped: 'slips the attack',
  healed: 'heals',
  interrupted: 'is interrupted',
}
const tells = ({ move, result, dmg }) =>
  `${title(move)}${result && HOW[result] ? ` ${HOW[result]}` : ''}${dmg ? ` for ${dmg}` : ''}`

const small = event => `<i class="k-${KIND[event.move] ?? 'start'}">${art(event.move)}</i>`

/**
 * The panel of a test. `moves` are the choices of the player by beat, `beat` is the one to look at,
 * `live` the one that the arena shows while the test `runs`, `note` what a gate did.
 * `rival` is HTML.
 */
export function benchPanel({ round, me, level, moves, beat, live, runs, note, rival }) {
  const foe = otherSeat(me)
  const now = round.beats[beat - 1]
  const [x, y] = [now[me], now[foe]]
  const planned = level === 'still' ? 'Stand still' : 'As they would'
  const chosen = moves[beat]
  const option = move =>
    `<button data-foe="${move}" data-f="foe-${move}" data-t="move:${move}" class="k-${KIND[move] ?? 'start'}" aria-pressed="${chosen === move}">${art(move)}<span>${short(move)}</span></button>`
  const refused = y.refused ? ` They could not do what you chose: ${esc(y.refused)}.` : ''
  return `<div class="b-head"><h3>Test fight <small>vs ${LEVELS[level].name.toLowerCase()}</small></h3><button data-act="endTest" data-f="endTest">Back to the cards</button></div>
<div class="beats" role="group" aria-label="Beats of the test">${round.beats
    .map((each, i) => {
      const [mine, theirs] = [each[me], each[foe]]
      const n = i + 1
      return `<button data-beat="${n}" data-f="beat-${n}" aria-pressed="${n === beat}" class="${mine.dmg > theirs.dmg ? 'win' : theirs.dmg > mine.dmg ? 'lose' : ''} ${moves[n] ? 'chosen' : ''} ${n === live ? 'live' : ''}" aria-label="Beat ${n}: you ${esc(tells(mine))}, they ${esc(tells(theirs))}"><b>${n}</b>${small(mine)}${small(theirs)}</button>`
    })
    .join('')}</div>
<p class="told"><b>Beat ${beat}.</b> You: ${esc(tells(x))}. ${rival}: ${esc(tells(y))}.${refused} <span>Health ${x.hp} : ${y.hp}, ${count(Math.abs(x.x - y.x), 'tile')} apart.</span></p>
${note ? `<ul class="notes"><li class="${note.tone}">${esc(note.text)}</li></ul>` : ''}
<h4>What do they do on beat ${beat}?</h4>
<div class="foes"><button data-foe="" data-f="foe-" aria-pressed="${!chosen}" class="plan">${planned}</button>${CHOICES.filter(
    move => move !== 'idle' || level !== 'still',
  )
    .map(option)
    .join('')}</div>
<div class="steps"><button data-act="stepBack" data-f="stepBack">Back</button><button data-act="play" data-f="play" class="go">${runs ? 'Pause' : 'Play'}</button><button data-act="step" data-f="step">Next beat</button><button data-act="forget" data-f="forget" ${Object.keys(moves).length ? '' : 'disabled'}>Clear choices</button></div>`
}
