// The panel beside the board: the hand, a card on the board, a gate, and what to do before and after the lock.
// Everything here only returns HTML. What a button does is in builder.js, found by its data attributes.
import { MAX_NAME_LENGTH, MOVES, VERSION, exits, isGate, movesOf, rules } from '../../engine/index.js'
import { menu } from '../menu.js'
import { art } from '../rulebook/art.js'
import { createRulebook, esc, gateFace, icon, moveFace, tagOf } from '../rulebook/index.js'
import { MAX_QUESTIONS } from './draft.js'
import { nameOf, say, sentence, shortOf } from './question.js'
import { LEVELS } from './sparring.js'
import { ARROW, DIRECTIONS, HAND, KIND, RULES, about, beside, count, short, speakOf, title, worth } from './words.js'

/** The rule cards of the builder call the players like the sheet with the questions does. */
export const rulebook = createRulebook({ names: () => ['me', 'the rival'] })

/** Cards say what they do under the rules that the match began with. */
export function explainBy(version = VERSION) {
  if (!movesOf(version)) return
  rulebook.use(rules(version))
  speakOf(version)
}

export const cardName = card => (isGate(card) ? 'Gate' : title(card.move))

/** The inside of a card on the board, as the arena draws it. After a try, a gate counts its answers: `ways` by way out. */
export function laidFace(card, ways) {
  if (!isGate(card)) return moveFace(card, { rulebook })
  const condition = way => {
    const times = ways ? `<b class="times">${ways[way] ?? 0}×</b>` : ''
    if (way === 'else') return times || '<span class="cond">else</span>'
    const { test } = card.if[way]
    const word = shortOf(test)
    const icons = times || (word ? `<span class="cond">${word}</span>` : rulebook.drawCondition(test))
    return `<span class="roomy cond">${esc(nameOf(test))}?</span><span class="slim">${icons}</span>${times && `<span class="roomy">${times}</span>`}`
  }
  return gateFace(card, { condition })
}

/* ---------- the hand ---------- */

const tile = (kind, { chosen, no }) =>
  `<button class="tile cd k-${KIND[kind]}" data-take="${kind}" data-t="move:${kind}" data-f="take-${kind}" aria-pressed="${chosen}" ${no ? 'aria-disabled="true"' : ''} aria-label="${esc(`${title(kind)}, ${worth(kind)}`)}">${moveFace({ move: kind }, { rulebook, foot: MOVES[kind].dmg ? '' : worth(kind) })}</button>`

/** `at` is the cell that gets the card, `covers` the card that lies there now. */
export function hand({ at, covers, current, refuse, group, left, limit }) {
  const old = covers && covers.round !== undefined
  const head = !covers
    ? at
      ? `<b>${at}</b> Pick a card for this cell`
      : 'Pick a card, or tap a cell first'
    : old
      ? `<b>${at}</b> ${icon('lock')} ${isGate(covers) ? 'Gate' : short(covers.move)} is locked. Cover it?`
      : `<b>${at}</b> Pick a card to replace ${cardName(covers)}`
  return `<div class="b-head ${covers ? '' : 'asks'}"><h3>${head}</h3><span class="left0">${left} of ${limit} left</span></div>
<div class="kinds" role="group" aria-label="Kinds of cards">${HAND.map(({ id, name }) => `<button data-group="${id}" data-f="group-${id}" class="${id === group ? 'on' : ''}">${name}</button>`).join('')}</div>
<div class="hand0" data-keep="hand">${HAND.map(({ id, name, moves }) => `<div class="fan ${id === group ? 'on' : ''}" data-fan="${id}" role="group" aria-label="${name}">${moves.map(kind => tile(kind, { chosen: current === kind, no: refuse(kind) })).join('')}</div>`).join('')}</div>
<p class="quiet only-small">Hold a card to read what it does.</p>`
}

/**
 * What this round brings: a place for every new card, and one beside them for the free gate. It shows at a glance what
 * is new and what is left. `picked` is the chosen cell.
 */
export function slots({ draft, picked }) {
  const moves = draft.cards.filter(card => !isGate(card))
  const { gate } = draft
  const slot = i => {
    const card = moves[i]
    if (!card) return `<span class="slot" aria-hidden="true">+</span>`
    return `<button class="slot k-${KIND[card.move]}" data-look="${card.at}" data-f="slot-${i}" aria-pressed="${card.at === picked}" aria-label="New: ${title(card.move)} on ${card.at}">${art(card.move)}<b>${card.at}</b></button>`
  }
  return `<div class="slots" role="group" aria-label="New in this round"><span class="cap0">New</span>${Array.from({ length: draft.limit }, (_, i) => slot(i)).join('')}<button class="slot gate0 ${gate ? 'laid' : ''}" data-t="gate" data-f="gate0" ${gate ? `data-look="${gate.at}" aria-pressed="${gate.at === picked}"` : 'data-take="gate"'} aria-label="${gate ? `Your gate is on ${gate.at}` : 'Lay your free gate'}">${icon('gate')}<b>${gate ? gate.at : 'Free gate'}</b></button></div>`
}

/** The card under the pointer while it is dragged. */
export const ghost = kind =>
  kind === 'gate'
    ? `<div class="cd gate"><header><b>${icon('gate')}Gate</b></header></div>`
    : `<div class="cd k-${KIND[kind]}">${moveFace({ move: kind }, { rulebook })}</div>`

/** What a card on a board does, for its rule card. `draft` gives the words for its ways out. */
export function explainLaid({ card, draft, round, mine }) {
  const locked = mine && card.round !== round
  const state = !mine
    ? ''
    : locked
      ? `Locked since round ${card.round}. It stays, but a new card can lie on top of it.`
      : 'New. You can move, change or take it back until you lock in.'
  const ways = exits(card)
    .map(([id, go]) => {
      const when =
        id === 'out'
          ? card.miss
            ? 'It worked'
            : 'Then'
          : id === 'miss'
            ? 'It failed'
            : id === 'else'
              ? noTo(card)
              : sentence(say(card.if[id].test))
      const tag = isGate(card) ? tagOf(card, id) : MARK[id]
      return `<li class="w${id}"><u>${tag}</u><div>${esc(when)}<span class="to"><s>${ARROW[go]}</s> ${esc(leadsTo(draft, card.at, go))}</span></div></li>`
    })
    .join('')
  const about = isGate(card)
    ? {
        icon: 'gate',
        title: card.name || 'Gate',
        html: `<p>${rulebook.link('The spark asks a gate on its way and takes the first way with a yes. That costs no beat.', 'gate')}</p>`,
      }
    : rulebook.moveCard(card.move)
  return { ...about, html: `${about.html}<ol class="ways">${ways}</ol>${state && `<p class="why">${state}</p>`}` }
}

/* ---------- ways out ---------- */

const MARK = { out: '✓', miss: '✗' }
const noTo = gate => (gate.if.length > 1 ? 'No to all' : 'No')

function leadsTo(draft, at, go) {
  const cell = beside(at, go)
  const card = cell && draft.top(cell)
  return card ? `to ${cell}, ${cardName(card)}` : cell ? `to ${cell}, still empty` : 'back to START'
}

/** Four arrows for one way out. `none` offers to have no such way. */
function arrows(draft, card, way, label, go, none) {
  const button = (side, face, label) =>
    `<button data-way="${way}" data-go="${side}" data-f="way-${way}-${side}" aria-pressed="${(go || '') === side}" aria-label="${esc(label)}">${face}</button>`
  return `<span class="arrows" role="group" aria-label="${esc(label)}">${none ? button('', 'Same', none) : ''}${DIRECTIONS.map(side => button(side, ARROW[side], `${side}, ${leadsTo(draft, card.at, side)}`)).join('')}</span>`
}

const way = (draft, card, id, label, go, none) =>
  `<div class="way w${id}"><u aria-hidden="true">${MARK[id] ?? 'N'}</u><span class="wt"><b>${label}</b><small>${go ? esc(leadsTo(draft, card.at, go)) : none}</small></span>${arrows(draft, card, id, label, go, none)}</div>`

/** The name of the card, and what to do with it as a whole. */
const cardHead = (at, name) =>
  `<div class="b-head"><h3><b>${at}</b> ${name}</h3><span class="does"><button data-act="back" data-f="back">Take back</button><button data-act="done" data-f="done">Done</button></span></div>`

const foot = card =>
  `<div class="b-foot"><label class="cardname"><span>Your name for it</span><input data-name maxlength="${MAX_NAME_LENGTH}" autocomplete="off" placeholder="optional" value="${esc(card.name || '')}"></label><button data-act="swap" data-f="swap">Change card</button></div>`

/** `rest` is how many beats of rest this card gets, if that is too few. */
export function moveCard({ draft, card, rest }) {
  const { facts, text } = about(card.move)
  return `${cardHead(card.at, title(card.move))}
<p class="what k-${KIND[card.move]}"><span class="pic">${art(card.move)}</span><span>${facts ? `<b>${facts}.</b> ` : ''}${esc(text)}</span></p>
${rest === null ? '' : `<p class="tires">It can come back ${rest ? `after only ${count(rest, 'beat')} of rest` : 'without any rest'}. It needs ${RULES.fresh} beats, or it hits half as hard.</p>`}
${way(draft, card, 'out', card.miss ? 'It worked' : 'Then go', card.out)}
${way(draft, card, 'miss', 'It failed', card.miss, 'same way')}
${foot(card)}`
}

/** `note` says what the gate did in the last try. */
export function gateCard({ draft, card, note }) {
  const many = card.if.length > 1
  return `${cardHead(card.at, 'Gate')}
${many ? '<p class="what">The first yes counts, from top to bottom.</p>' : ''}
${note ? `<ul class="notes"><li class="${note.tone}">${esc(note.text)}</li></ul>` : ''}
${card.if
  .map(
    (
      branch,
      i,
    ) => `<div class="ask w${i}"><u aria-hidden="true">${many ? i + 1 : '?'}</u><button class="q" data-ask="${i}" data-f="ask-${i}" aria-label="Question ${i + 1}: ${esc(say(branch.test))}. Change it"><span><b>${esc(nameOf(branch.test))}?</b><small>${esc(sentence(say(branch.test)))}</small></span><em>Change</em></button>${many ? `<button class="x" data-drop="${i}" data-f="drop-${i}" aria-label="Remove question ${i + 1}">×</button>` : ''}
<div class="yes"><span class="wt"><b>Yes</b><small>${esc(leadsTo(draft, card.at, branch.go))}</small></span>${arrows(draft, card, i, many ? `Yes to question ${i + 1}` : 'Yes', branch.go)}</div></div>`,
  )
  .join('')}
${way(draft, card, 'else', noTo(card), card.else)}
${card.if.length < MAX_QUESTIONS ? '<button class="more" data-act="more" data-f="more">Ask something else too</button>' : ''}
${foot(card)}`
}

/* ---------- before and after the lock ---------- */

export const noteList = notes =>
  `<ul class="notes">${notes.map(note => `<li class="${note.tone}">${note.at ? `<button data-look="${note.at}">${esc(note.text)}</button>` : esc(note.text)}</li>`).join('')}</ul>`

/** All moves are laid. `free` says that the gate is not. */
export const ready = ({ notes, free }) => `<div class="b-head"><h3>All cards are laid</h3></div>
${free ? `<button class="gate1" data-take="gate" data-t="gate" data-f="gate1">${icon('gate')}<span><b>Use your free gate</b><small>"If the rival is close, play this. Otherwise play that." You choose the words, and the pipes join themselves.</small></span></button>` : ''}
${noteList(notes)}
<p class="quiet">Tap or drag a glowing card to change it.</p>`

/** What to say, undo, try and lock. `alone` means that no rival has come yet, `sure` that the player was asked once. */
export function buttons({ draft, busy, sure, alone, taunt, level, known }) {
  const off = no => (no ? 'disabled' : '')
  const lock = busy ? 'Locking...' : alone ? 'No rival yet' : sure ? 'Lock anyway' : 'Lock in'
  const options = Object.entries(LEVELS).map(([value, { name, about, icon: symbol }]) => {
    const none = value === 'known' && !known
    return { value, name, about: none ? 'They have none yet' : about, icon: icon(symbol), disabled: none }
  })
  const against = menu({
    attrs: 'data-against data-f="against"',
    label: 'Who you try it against',
    options,
    now: level,
    face: '▾',
    cls: 'against',
  })
  return `<button data-act="say" data-f="say" class="say0 ${taunt ? 'set' : ''}" aria-label="${taunt ? `You say: ${esc(taunt)}. Change it` : 'Say something to your rival'}">${icon('coach')}<span class="roomy">${taunt ? 'Said' : 'Say something'}</span></button><button data-act="undo" data-f="undo" ${off(!draft.canUndo)}>Undo</button><button data-act="try" data-f="try" ${off(!draft.board.length)}>Try it<small>vs ${level === 'still' ? 'nobody' : level}</small></button>${against}<button class="go" data-act="lock" data-f="lock" ${off(busy || alone)}>${lock}</button>`
}

/** In the next two, `rival` is HTML. */
export const locked = ({
  rival,
  late,
  cards,
  live,
}) => `<div class="b-big"><span class="lock">${icon('shield')}</span><h3 tabindex="-1" data-f="said">Your ${count(cards, 'card')} ${cards === 1 ? 'is' : 'are'} locked</h3>
${late ? `<p>${rival} ran out of time. The round goes on without their cards.</p>` : ''}${live ? '<p class="quiet">Leave this page open. It turns your cards over when your rival is ready. If it stays closed for five minutes then, you lose the fight.</p>' : ''}</div>`

export const showing = () =>
  `<div class="b-big"><h3 tabindex="-1" data-f="said">Both boards are locked</h3><p>Turning the cards over.</p></div>`

/** `share` is the cheese as a picture, `rounds` how it went. */
export const ending = (
  { title, text },
  again,
  share,
  rounds,
) => `<div class="b-big end">${share}<h3 tabindex="-1" data-f="said">${title}</h3>
<p>${text}</p><p class="go2"><button class="go" data-act="again" data-f="again">${again}</button><a class="btn" href="/">To the lobby</a></p>${rounds}</div>`

/** Every way out of a card in words, for the label of its cell. */
export const waysOut = (draft, card) =>
  exits(card)
    .map(
      ([id, go]) =>
        `${id === 'out' ? (card.miss ? 'if it works' : 'then') : id === 'miss' ? 'if it fails' : id === 'else' ? 'otherwise' : `if ${say(card.if[id].test)}`} ${go} ${leadsTo(draft, card.at, go)}`,
    )
    .join('; ')
