// Everything the builder says about the match around the board: round and score, the tabs, the last round, the rival,
// and the one line above the buttons. It only turns what it is given into HTML or text.
import { ROUNDS, otherSeat } from '../../engine/index.js'
import { isPractice } from '../../game/practice.js'
import { report } from '../../game/report.js'
import { esc, icon } from '../rulebook/index.js'
import { notes } from './insight.js'
import { dealt, prizeOf, track } from './scoreboard.js'
import { opening, simulated, tally, verdict } from './verdict.js'
import { RULES, count, named, title } from './words.js'

/**
 * What the match asks of the player: `waiting` for a rival, `choose` cards, `locked` and waiting, `show` while the
 * cards turn over, or `done`.
 */
export function phaseOf(match, me) {
  if (match.status !== 'live') return match.status
  if (match.phase === 'show') return 'show'
  return match[me].ready ? 'locked' : 'choose'
}

/** Somebody on another device is done and waits for this player. The bot never waits, and at one device it goes without saying. */
export const rivalWaits = (match, me) =>
  phaseOf(match, me) === 'choose' && !match.house && !match.couch && !!match[otherSeat(me)]?.ready

export const waitsText = (match, me) => `${plainName(rivalOf(match, me))} has locked.`

export const rivalOf = (match, me) => match[otherSeat(me)]?.name || 'nobody yet'

/** A name inside a sentence. It may be written from right to left. */
export const nameTag = name => `<bdi>${esc(name)}</bdi>`

/** The same where only text is possible: invisible marks keep the words around it in place. */
const plainName = name => `\u2068${name}\u2069`

export const headline = match =>
  match.status === 'done' ? 'The fight is over' : `Round ${match.round} <small class="unseen">of ${ROUNDS}</small>`

/** Side a stands on the left, like in the arena, and one of the two is called "You". */
export function score(match, me) {
  const locked = rivalWaits(match, me)
    ? `<span class="set0">${icon('lock')}<span class="unseen">has locked</span></span>`
    : ''
  const side = seat => {
    const named = match.couch && nameTag(match[seat].name) // "You" means nothing when two share the screen
    const name =
      seat === me
        ? `<b class="you">${named || 'You'}</b>`
        : `<span class="foe">${nameTag(rivalOf(match, me))}</span>${locked}`
    const parts = [`<i class="dot" style="background:var(--${seat})"></i>`, name, `<b>${match[seat]?.cheese ?? 0}</b>`]
    return `<span class="side0" style="--w:var(--${seat})">${(seat === 'a' ? parts : parts.reverse()).join('')}</span>`
  }
  return `${side('a')}<i class="colon">:</i>${track(match, seat => callOf(match, me, seat))}${side('b')}`
}

/** How a side is called in plain text. */
export const callOf = (match, me, seat) => (seat === me && !match.couch ? 'you' : (match[seat]?.name ?? 'nobody'))

/** What the last round has to bring this player, or '' before it. */
export function stakes(match, me) {
  if (match.round !== ROUNDS || match.status !== 'live') return ''
  const mine = match[me]
  const theirs = match[otherSeat(me)]
  const lead = mine.cheese - theirs.cheese
  const win = prizeOf(match)
  const best = win + RULES.ko_bonus
  const damage = `more damage in the whole fight decides. You have ${mine.dealt}, they have ${theirs.dealt}`
  const start = `Last round, ${mine.cheese} to ${theirs.cheese} wedges.`
  if (lead > best) return `${start} The Big Cheese is already yours.`
  if (-lead > best) return `${start} The Big Cheese is out of reach.`
  if (lead === 0) return `${start} Whoever wins it takes the Big Cheese. After a draw, ${damage}.`
  if (lead > 0) {
    if (lead > win) return `${start} Only a knockout against you can still level it. Then ${damage}.`
    if (lead === win)
      return `${start} You win unless you lose it. If you lose without a knockout it is level, and ${damage}.`
    return `${start} Win it or draw it, and the Big Cheese is yours.`
  }
  if (-lead > win) return `${start} You need a knockout to level it. Then ${damage}.`
  if (-lead === win) return `${start} A knockout wins the Big Cheese. Any other win levels it, and ${damage}.`
  return `${start} Win it, and the Big Cheese is yours.`
}

export function clockText(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const RESULT = { win: 'won', lose: 'lost', draw: 'draw' }

export function tabs(match, me, open) {
  const over = match.couch && match.status === 'done' // then both look at it
  const last = !over && match.rounds.at(-1)
  const result = last && verdict(last, me).result
  return [
    ['mine', over ? `Board of ${nameTag(match[me].name)}` : 'Your board'],
    [
      'rival',
      match.boards[otherSeat(me)].length && (over ? `Board of ${nameTag(rivalOf(match, me))}` : "Rival's board"),
    ],
    ['last', last && `Round ${last.round}: ${RESULT[result]}`, result],
  ]
    .filter(([, text]) => text)
    .map(
      ([id, text, cls = '']) =>
        `<button role="tab" data-tab="${id}" data-f="tab-${id}" class="${cls}" aria-selected="${open === id}" aria-controls="b-host" tabindex="${open === id ? 0 : -1}">${text}</button>`,
    )
    .join('')
}

/** Their cards against the board that they can see, which is all that anybody knows now. */
export function rivalText(match, me) {
  const foe = otherSeat(me)
  if (!match.boards[foe].length) return `<p>${nameTag(rivalOf(match, me))} has no cards yet.</p>`
  const round = simulated(match, me, match.boards[me])
  const [best] = tally(round, foe)
  return `<p>Against your board from the last round they open with <b>${runs(opening(round, foe)).join(', ')}</b>.${best ? ` Watch out for <b>${title(best[0])}</b>: it deals ${best[1]} damage over the round.` : ''} They add up to ${RULES.cards_per_round.later} cards and a gate that you cannot see yet.</p>`
}

/** "Sky Kick", "3× Jab Flurry" */
function runs(moves) {
  const out = []
  for (const move of moves) {
    if (out.at(-1)?.move === move) out.at(-1).n++
    else out.push({ move, n: 1 })
  }
  return out.map(({ move, n }) => (n > 1 ? `${n}× ` : '') + title(move))
}

export function lastRound(match, me) {
  const last = match.rounds.at(-1)
  const { text, result } = verdict(last, me, true)
  const rival = nameTag(rivalOf(match, me))
  const taunt = last.taunts?.[otherSeat(me)]
  // Agents read the path of a beat. People have the arena for that.
  const lines = report(match, me)
    .notes.filter(note => !/^(Your best|Their biggest threat):/.test(note)) // the bars show those
    .map(note => named(note).replace(/ The path of those beats says .*$/, ''))
  return `<div class="last ${result}"><h3>${esc(text)}</h3>${last.winner ? `<p>${last.winner === me ? 'You take' : `${rival} takes`} ${count(last.prize + last.bonus, 'wedge')}.</p>` : ''}${taunt ? `<p class="says">${rival}: “<bdi>${esc(taunt)}</bdi>”</p>` : ''}${dealt(last, [me, otherSeat(me)], ['You dealt', `${rival} dealt`])}<ul>${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul></div>`
}

/** The end of a match for this player: `{ title, text }`, as HTML. */
export function outcome(match, me) {
  const rival = nameTag(rivalOf(match, me))
  const mine = match[me]
  const theirs = match[otherSeat(me)]
  const won = match.winner === me
  const lost = match.winner === otherSeat(me)
  const title = won ? 'The Big Cheese is yours' : lost ? 'You get a crumb' : 'Nobody takes the cheese'
  if (!theirs) return { title: 'Nobody came', text: '' }
  const wedges = `${mine.cheese} to ${theirs.cheese} wedges`
  if (match.reason === 'forfeit')
    return won ? { title, text: `${rival} gave up.` } : { title: 'You gave up', text: `${rival} takes the Big Cheese.` }
  if (match.rounds.length === ROUNDS && mine.cheese === theirs.cheese) {
    const damage = `You dealt ${mine.dealt}, ${rival} dealt ${theirs.dealt}.`
    if (!won && !lost) return { title: 'A perfect tie', text: `${wedges}, and the same damage. You share the cheese.` }
    return {
      title: won ? 'Level, but the cheese is yours' : 'So close: level, but not enough',
      text: `${wedges}. When the wedges are level, more damage in the whole fight wins. ${damage}`,
    }
  }
  const why = /more cheese/.test(match.reason) ? '' : ` ${esc(match.reason[0].toUpperCase() + match.reason.slice(1))}.`
  return { title, text: `${wedges}.${why}` }
}

/** The same when both players look at one screen. */
export function neutral(match) {
  const { a, b, winner, reason } = match
  const wedges = `${nameTag(a.name)} ${a.cheese}, ${nameTag(b.name)} ${b.cheese} wedges`
  if (!winner) return { title: 'Nobody takes the cheese', text: `${wedges}, and the same damage.` }
  const title = `${nameTag(match[winner].name)} takes the Big Cheese`
  if (reason === 'forfeit') return { title, text: `${nameTag(match[otherSeat(winner)].name)} gave up.` }
  const damage = a.cheese === b.cheese ? ` More damage decides: ${a.dealt} to ${b.dealt}.` : ''
  return { title, text: `${wedges}.${damage}` }
}

/** Without a connection nothing else matters. The bot needs none. */
const offline = match => !isPractice(match.match) && match.status !== 'done' && globalThis.navigator?.onLine === false

/** `[tone, text]` for the line above the buttons: the most urgent thing first. */
export function status({ match, me, draft, state }) {
  if (offline(match) || state.trying)
    return [
      'warn',
      `${offline(match) ? 'No connection' : 'No answer yet'}. Your cards are safe, and this page keeps trying by itself.`,
    ]
  if (state.flash) return ['warn', state.flash]
  if (state.sure) return ['warn', `You can still lay ${count(draft.left, 'card')}. Press again to lock without.`]
  if (state.verdict) return [state.verdict.result, state.verdict.text]
  const phase = phaseOf(match, me)
  if (phase === 'done') return ['', '']
  if (phase === 'show') return ['', '']
  if (phase === 'locked') return ['', `Waiting for ${plainName(rivalOf(match, me))}.`]
  if (state.held)
    return [
      '',
      `Now tap the cell for ${state.held === 'gate' ? 'the gate' : title(state.held)}. It covers the card there.`,
    ]
  if (state.news && draft.cards.length) return ['', state.news] // the first line of help is worth more
  if (!draft.cards.length && stakes(match, me)) return ['', stakes(match, me)]
  if (!draft.cards.length)
    return [
      '',
      match.round === 1
        ? 'More health wins the round. Each beat the spark plays a card and moves on.'
        : `Lay ${count(draft.limit, 'new card')}. ${draft.suggest() ? 'Locked ones stay, but you can cover them.' : 'Cover a locked one to lead the spark somewhere new.'}`,
    ]
  const warning = notes(draft.board, match.round).find(note => note.tone === 'warn')
  if (warning) return ['warn', warning.text]
  if (phase === 'waiting') return ['', 'You can lock when a rival is here.']
  if (!draft.left && !draft.gate) return ['', 'Your free gate is still there.']
  if (!draft.left) return ['good', 'Try it, or lock in.']
  const how = draft.suggest() ? 'Tap the cell with the plus.' : 'Tap a card to cover it.'
  return ['', `${count(draft.left, 'card')} left. ${how}`]
}
