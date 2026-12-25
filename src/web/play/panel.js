// The panel beside the board: the hand, a card on the board, a gate, and what to do before and after the lock.
// Everything here only returns HTML. What a button does is in builder.js, found by its data attributes.
import { MAX_NAME_LENGTH, exits, isGate } from '../../engine/index.js'
import { art } from '../rulebook/art.js'
import { esc, icon } from '../rulebook/index.js'
import { MAX_QUESTIONS } from './draft.js'
import { nameOf, say, sentence } from './question.js'
import { LEVELS } from './sparring.js'
import { ARROW, DIRECTIONS, HAND, KIND, RULES, about, beside, count, short, title, worth } from './words.js'

export const kindOf = card => (isGate(card) ? 'gate' : KIND[card.move])
export const cardName = card => (isGate(card) ? 'Gate' : title(card.move))

/* ---------- the hand ---------- */

function tile(kind, { chosen, no }) {
  const gate = kind === 'gate'
  const name = gate ? 'Gate' : title(kind)
  const small = gate ? 'asks first' : worth(kind)
  return `<button class="tile k-${gate ? 'gate' : KIND[kind]}" data-take="${kind}" data-f="take-${kind}" aria-pressed="${chosen}" ${no ? 'aria-disabled="true"' : ''} aria-label="${esc(`${name}, ${small}`)}">${gate ? `<span class="pic">${icon('gate')}</span>` : `<span class="pic">${art(kind)}</span>`}<b>${gate ? 'Gate' : `<span class="slim">${short(kind)}</span><span class="roomy">${name}</span>`}</b><small>${small}</small></button>`
}

/** `at` is the cell that gets the card, `covers` the card that lies there now. */
export function hand({ at, covers, current, refuse, group, left, limit }) {
  const head = covers
    ? `<b>${at}</b> Pick a card to ${covers.round === undefined ? 'replace' : 'cover'} ${cardName(covers)}`
    : at
      ? `<b>${at}</b> Pick a card for this cell`
      : 'Pick a card, or tap a cell first'
  const groups = [...HAND, { id: 'gate', name: 'Gate', moves: ['gate'] }]
  return `<div class="b-head"><h3>${head}</h3><span class="left0">${left} of ${limit} left</span></div>
<div class="kinds" role="group" aria-label="Kinds of cards">${groups.map(({ id, name }) => `<button data-group="${id}" data-f="group-${id}" class="${id === group ? 'on' : ''}">${name}</button>`).join('')}</div>
<div class="hand0" data-keep="hand">${groups.map(({ id, name, moves }) => `<div class="fan ${id === group ? 'on' : ''}" data-fan="${id}" role="group" aria-label="${name}">${moves.map(kind => tile(kind, { chosen: current === kind, no: refuse(kind) })).join('')}</div>`).join('')}</div>`
}

/** The card under the pointer while it is dragged. */
export function ghost(kind) {
  const gate = kind === 'gate'
  return `<div class="bc k-${gate ? 'gate' : KIND[kind]}"><b>${gate ? 'Gate' : title(kind)}</b>${gate ? icon('gate') : art(kind)}</div>`
}

/* ---------- ways out ---------- */

const MARK = { out: '✓', miss: '✗', else: 'E' }

function leadsTo(draft, at, go) {
  const cell = beside(at, go)
  const card = cell && draft.top(cell)
  return card ? `to ${cell}, ${cardName(card)}` : cell ? `to ${cell}, still empty` : 'back to START'
}

/** Four arrows for one way out. `none` offers to have no such way. */
function arrows(draft, card, way, go, none) {
  const button = (side, face, label) =>
    `<button data-way="${way}" data-go="${side}" data-f="way-${way}-${side}" aria-pressed="${(go || '') === side}" aria-label="${esc(label)}">${face}</button>`
  return `<span class="arrows">${none ? button('', 'Same', none) : ''}${DIRECTIONS.map(side => button(side, ARROW[side], `${side}, ${leadsTo(draft, card.at, side)}`)).join('')}</span>`
}

const way = (draft, card, id, label, go, none) =>
  `<div class="way w${id}"><u aria-hidden="true">${MARK[id] ?? id + 1}</u><span class="wt"><b>${label}</b><small>${go ? esc(leadsTo(draft, card.at, go)) : none}</small></span>${arrows(draft, card, id, go, none)}</div>`

const foot = card =>
  `<div class="b-foot"><label class="cardname"><span>Your name for it</span><input data-name maxlength="${MAX_NAME_LENGTH}" autocomplete="off" placeholder="optional" value="${esc(card.name || '')}"></label><button data-act="swap" data-f="swap">Swap</button><button data-act="back" data-f="back">Take back</button></div>`

/** `rest` is how many beats of rest this card gets, if that is too few. */
export function moveCard({ draft, card, rest }) {
  const { facts, text } = about(card.move)
  return `<div class="b-head"><h3><b>${card.at}</b> ${title(card.move)}</h3><button data-act="done" data-f="done">Done</button></div>
<p class="what k-${KIND[card.move]}"><span class="pic">${art(card.move)}</span><span>${facts ? `<b>${facts}.</b> ` : ''}${esc(text)}</span></p>
${rest === null ? '' : `<p class="tires">It can come back ${rest ? `after only ${count(rest, 'beat')} of rest` : 'without any rest'}. It needs ${RULES.fresh} beats, or it hits half as hard.</p>`}
${way(draft, card, 'out', card.miss ? 'It worked' : 'Then go', card.out)}
${way(draft, card, 'miss', 'It failed', card.miss, 'same way')}
${foot(card)}`
}

export function gateCard({ draft, card }) {
  return `<div class="b-head"><h3><b>${card.at}</b> Gate</h3><button data-act="done" data-f="done">Done</button></div>
<p class="what"><span>The first question with a yes decides where the spark goes. Asking takes no beat.</span></p>
${card.if
  .map(
    (
      branch,
      i,
    ) => `<div class="ask w${i}"><u aria-hidden="true">${i + 1}</u><button class="q" data-ask="${i}" data-f="ask-${i}" aria-label="Question ${i + 1}: ${esc(say(branch.test))}. Change it"><b>${esc(nameOf(branch.test))}?</b><small>${esc(sentence(say(branch.test)))}</small></button>${card.if.length > 1 ? `<button class="x" data-drop="${i}" data-f="drop-${i}" aria-label="Remove question ${i + 1}">×</button>` : ''}
<div class="yes"><span class="wt"><b>Yes</b><small>${esc(leadsTo(draft, card.at, branch.go))}</small></span>${arrows(draft, card, i, branch.go)}</div></div>`,
  )
  .join('')}
${card.if.length < MAX_QUESTIONS ? '<button class="more" data-act="more" data-f="more">Ask something else too</button>' : ''}
${way(draft, card, 'else', 'Else', card.else)}
${foot(card)}`
}

/* ---------- before and after the lock ---------- */

export const noteList = notes =>
  `<ul class="notes">${notes.map(note => `<li class="${note.tone}">${note.at ? `<button data-look="${note.at}">${esc(note.text)}</button>` : esc(note.text)}</li>`).join('')}</ul>`

export const ready = notes => `<div class="b-head"><h3>All cards are laid</h3></div>
<div class="only-small">${noteList(notes)}</div>
<p class="quiet">Tap a new card on the board to change it. Try your board, say something to your rival, or lock in.</p>`

/** What to say, undo, try and lock. `alone` means that no rival has come yet, `sure` that the player was asked once. */
export function buttons({ draft, busy, sure, alone, taunt, level, known }) {
  const off = no => (no ? 'disabled' : '')
  const lock = busy ? 'Locking...' : alone ? 'No rival yet' : sure ? 'Lock anyway' : 'Lock in'
  const options = Object.entries(LEVELS)
    .map(([id, { name, about }]) => {
      const none = id === 'known' && !known
      return `<option value="${id}" ${id === level ? 'selected' : ''} ${off(none)}>${name}: ${none ? 'none yet' : about}</option>`
    })
    .join('')
  return `<button data-act="say" data-f="say" class="say0 ${taunt ? 'set' : ''}" aria-label="${taunt ? `You say: ${esc(taunt)}. Change it` : 'Say something to your rival'}">${icon('coach')}<span class="roomy">${taunt ? 'Said' : 'Say something'}</span></button><button data-act="undo" data-f="undo" ${off(!draft.canUndo)}>Undo</button><button data-act="try" data-f="try" ${off(!draft.board.length)}>Try it<small>vs ${level}</small></button><label class="against" title="Who you try it against"><span aria-hidden="true">▾</span><select data-against data-f="against" aria-label="Who you try it against">${options}</select></label><button class="go" data-act="lock" data-f="lock" ${off(busy || alone)}>${lock}</button>`
}

/** In the next two, `rival` is HTML. */
export const locked = ({
  rival,
  late,
  cards,
  live,
}) => `<div class="b-big"><span class="lock">${icon('shield')}</span><h3>Your ${count(cards, 'card')} ${cards === 1 ? 'is' : 'are'} locked</h3>
<p>${late ? `${rival} ran out of time. The round goes on without their cards.` : `${rival} is still choosing. The fight starts by itself.`}</p><p class="quiet">${live ? 'Leave this page open. It turns your cards over when your rival is ready. If it stays closed for five minutes then, you lose the fight.' : 'Nobody sees your new cards before both boards are locked.'}</p></div>`

export const showing = rival =>
  `<div class="b-big"><h3>Both boards are locked</h3><p>Turning the cards over. ${rival} has to show theirs too.</p></div>`

export const ending = ({ title, text }, again) => `<div class="b-big end"><h3>${title}</h3>
<p>${text}</p><p class="go2"><button class="go" data-act="again" data-f="again">${again}</button><a class="btn" href="/">To the lobby</a></p></div>`

/** Every way out of a card in words, for the label of its cell. */
export const waysOut = (draft, card) =>
  exits(card)
    .map(
      ([id, go]) =>
        `${id === 'out' ? (card.miss ? 'if it works' : 'then') : id === 'miss' ? 'if it fails' : id === 'else' ? 'otherwise' : `if ${say(card.if[id].test)}`} ${go} ${leadsTo(draft, card.at, go)}`,
    )
    .join('; ')
