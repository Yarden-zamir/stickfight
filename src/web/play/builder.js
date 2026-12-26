// The deck builder: what a player sees and does between two rounds. It draws the match it is given with `update`,
// and sends nothing itself except the locked cards through `player`. This file holds the state and the commands.
import { START, cleanCards, isGate, otherSeat } from '../../engine/index.js'
import { icon } from '../rulebook/index.js'
import { drawBoard } from './board-view.js'
import { createDraft } from './draft.js'
import { listen } from './input.js'
import { analyse, notes } from './insight.js'
import { askForTaunt, askToLeave } from './dialogs.js'
import {
  buttons,
  ending,
  explainLaid,
  gateCard,
  hand,
  locked,
  moveCard,
  noteList,
  ready,
  showing,
  slots,
} from './panel.js'
import { PRESETS } from './question.js'
import { askForQuestion } from './question-sheet.js'
import * as readout from './readout.js'
import { guess, isKnown, levelFor, spar, sparText } from './sparring.js'
import { named } from './words.js'

const SOON = 60_000
const SURE = 700 // the second click of a double click is not an answer
const RETRY = 4000

/** The request never got an answer, in the words of every browser. */
const isLost = error =>
  !error.status && (error.name === 'TimeoutError' || /fetch|network|load failed/i.test(error.message))
const nowhere = { read: () => undefined, write() {}, drop() {} }

/** What the player is doing besides the draft. It starts anew every round. */
const FRESH = {
  pick: null,
  swap: false,
  tab: 'mine',
  group: 'attack',
  flash: '', // why something did not work
  news: '', // something worth knowing, until the next change
  verdict: null,
  tried: null, // the rounds of the last try, and which of them is shown
  sure: 0, // when the player was asked whether to lock without all cards
  busy: false,
  trying: false, // locking without a connection
}

/**
 * `me` is the seat of the visitor. `player` needs `lock`, `quit` and `cancel`. `onPreview` gets a round to show in the
 * arena, or null when it is out of date. `memory` keeps drafts for a closed tab, `now` is the clock of the match, and
 * `onAgain` starts the next fight. When two players share the device, `sit` gives the builder to the other one.
 */
export function createBuilder({
  el,
  me: first,
  player,
  onPreview = () => {},
  memory = nowhere,
  now = Date.now,
  onAgain = () => {},
}) {
  let me = first
  let foe = otherSeat(me)
  let match = null
  let draft = null
  let state = { ...FRESH, taunt: '' }
  let view = null
  let seen = ''
  let guesses = {} // boards by level, for this round

  el.innerHTML = `<header class="b-top"><h2></h2><span class="score"></span><span class="clock" role="timer"></span><button class="flag" data-act="leave" aria-label="Give up this fight">${icon('round')}<span class="roomy">Give up</span></button></header>
<div class="b-board"><div class="tabs" role="tablist" aria-label="What to look at"></div><div class="host" id="b-host" role="tabpanel"></div><div class="slots0"></div><div class="under"></div></div>
<div class="b-panel" data-aside></div>
<div class="b-bar"><p class="status" role="status"></p><div class="acts"></div></div>`
  const $ = selector => el.querySelector(selector)

  const phase = () => readout.phaseOf(match, me)
  const canBuild = () => !!match && (phase() === 'choose' || phase() === 'waiting')
  const picked = () => (state.pick ? draft.find(state.pick) : undefined)
  const kindAt = at => {
    const card = draft.find(at)
    return card ? (isGate(card) ? 'gate' : card.move) : null
  }

  /* ---------- the match changes ---------- */

  function update(next) {
    match = next
    const { round } = match
    const news = [match.status, round, match.phase, match[me].ready, match[foe]?.ready, match[foe]?.name].join()
    if (draft?.round !== round) beginRound(round)
    else if (news === seen) return
    seen = news
    if (match.status === 'done') memory.drop(key())
    draw()
    if (canBuild() && draft.board.length) view?.trace()
  }

  function beginRound(round) {
    const saved = memory.read(key())
    const kept = saved?.round === round ? saved : { cards: [], taunt: '' }
    draft = createDraft({ round, laid: match.boards[me], cards: legal(kept.cards, round), onChange: changed })
    guesses = {}
    state = { ...FRESH, taunt: kept.taunt || '', pick: draft.board.length ? null : START }
  }

  const key = () => `draft:${match.match}${match.couch ? `:${me}` : ''}`
  const remember = () => memory.write(key(), { round: draft.round, cards: draft.cards, taunt: state.taunt })

  /** Whatever a browser has kept, only cards that may be laid get back on the board. */
  function legal(cards, round) {
    try {
      return cleanCards(cards, round).map(({ round: _, ...card }) => card)
    } catch {
      return []
    }
  }

  function changed() {
    if (state.verdict) onPreview(null)
    Object.assign(state, { verdict: null, tried: null, sure: 0, flash: '', news: '' })
    remember()
  }

  /* ---------- drawing ---------- */

  function draw() {
    if (input.dragging()) return
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset.f : null
    el.dataset.phase = phase()
    $('.b-top h2').innerHTML = readout.headline(match)
    $('.score').innerHTML = readout.score(match, me)
    $('.flag').hidden = match.status === 'done'
    $('.tabs').innerHTML = readout.tabs(match, me, state.tab)
    drawStatus()
    drawHost()
    drawPanel()
    $('.acts').hidden = !canBuild()
    $('.acts').innerHTML = buttons({
      draft,
      busy: state.busy,
      sure: state.sure,
      alone: phase() === 'waiting',
      taunt: state.taunt,
      level: level(),
      known: isKnown(match, me),
    })
    tick()
    if (focus) ($(`[data-f="${focus}"]`) || $('.cell[tabindex="0"]'))?.focus({ preventScroll: true })
  }

  function tick() {
    const clock = $('.clock')
    clock.hidden = !match.deadline || match.status === 'done'
    if (clock.hidden) return
    const left = Math.max(0, match.deadline - now())
    const text = readout.clockText(left)
    if (clock.textContent === text) return
    clock.textContent = text
    clock.classList.toggle('soon', left < SOON && phase() === 'choose')
    clock.setAttribute('aria-label', `${text} left`)
  }

  function drawHost() {
    view?.stop()
    view = null
    $('.slots0').innerHTML = canBuild() && state.tab === 'mine' ? slots({ draft, picked: state.pick }) : ''
    if (state.tab === 'last') {
      $('.host').innerHTML = readout.lastRound(match, me)
      $('.under').innerHTML = ''
      return
    }
    const mine = state.tab === 'mine'
    const cards = mine ? draft.board : match.boards[foe]
    view = drawBoard($('.host'), {
      cards,
      draft: mine ? draft : createDraft({ round: match.round, laid: cards }),
      insight: analyse(cards),
      round: match.round,
      pick: state.pick,
      next: draft.left || !draft.gate ? draft.suggest() : null,
      live: mine && canBuild(),
      mine,
    })
    $('.under').innerHTML = mine ? noteList(canBuild() ? otherNotes() : []) : readout.rivalText(match, me)
  }

  /** The notes without the one that stands above the buttons already. */
  function otherNotes() {
    const said = $('.status').textContent
    return notes(draft.board, match.round).filter(note => note.text !== said)
  }

  /** The panel keeps its place while it still shows the same thing. */
  function drawPanel() {
    const box = $('.b-panel')
    const card = picked()
    const strip = $('.hand0')?.scrollLeft
    const subject = [phase(), state.pick, state.swap, !!card].join()
    const down = box.dataset.subject === subject ? box.scrollTop : 0
    box.innerHTML = panel(card)
    box.dataset.subject = subject
    box.scrollTop = down
    if (strip && $('.hand0')) $('.hand0').scrollLeft = strip
  }

  function panel(card) {
    const rival = readout.nameTag(readout.rivalOf(match, me))
    if (phase() === 'done')
      return ending(
        match.couch ? readout.neutral(match) : readout.outcome(match, me),
        match.house ? 'Fight the bot again' : 'Fight again',
      )
    if (phase() === 'show') return showing(rival)
    if (phase() === 'locked')
      return locked({
        rival,
        late: match.deadline && match.deadline < now(),
        cards: draft.cards.length,
        live: !match.house,
      })
    if (card && !state.swap) return isGate(card) ? gateCard({ draft, card }) : moveCard({ draft, card, rest: rest() })
    if (!draft.left && !state.swap)
      return ready({ notes: otherNotes(), free: !draft.gate, at: state.pick || draft.suggest() })
    const at = state.pick
    const target = at || draft.suggest() || START
    return hand({
      at,
      covers: at && draft.top(at),
      current: at && kindAt(at),
      refuse: kind => draft.refuse(target, kind),
      group: state.group,
      left: draft.left,
      limit: draft.limit,
    })
  }

  /** Beats of rest between two uses of the chosen card if they are too few, else null. */
  function rest() {
    if (match.round === 1) return null // one note says it for the whole first board
    const { top, tired } = analyse(draft.board)
    const beats = tired.get(top.get(state.pick))
    return beats ? beats - 1 : null
  }

  function drawStatus() {
    const [tone, text] = readout.status({ match, me, draft, state })
    const line = $('.status')
    line.className = `status ${tone}`
    if (line.textContent !== text) line.textContent = text // a new text is read aloud, the same one is not
  }

  /* ---------- trying, locking and leaving ---------- */

  const level = () => levelFor(match, me, memory.read('against'))

  /** Fights the likely boards of the rival and shows one of these rounds. The next press shows the next one. */
  function tryIt() {
    const now = level()
    if (!state.tried) {
      guesses[now] ??= now === 'known' ? [match.boards[foe]] : guess(match, me, now)
      const mine = [...match.boards[me], ...cleanCards(draft.cards, match.round)]
      state.tried = { ...spar(match, me, mine, guesses[now]), next: 0 }
    }
    const { tried } = state
    const round = tried.rounds[tried.next++ % tried.rounds.length]
    set({ verdict: sparText(now, tried, round, me), flash: '', sure: 0 })
    onPreview(round)
  }

  function against(wish) {
    memory.write('against', wish)
    changed()
    draw()
    if (draft.board.length) tryIt()
  }

  async function lock() {
    if (state.busy || Date.now() - state.sure < SURE) return
    if (draft.left && !state.sure) return set({ sure: Date.now(), flash: '', verdict: null })
    remember()
    onPreview(null)
    set({ busy: true, sure: 0, flash: '', news: '', verdict: null, pick: null, tab: 'mine' })
    const { round } = draft
    const slow = setTimeout(() => set({ trying: true }), RETRY)
    try {
      update(await persist(() => player.lock(match.match, draft.cards, state.taunt, { round, seat: me })))
    } catch (error) {
      state.flash = `Not locked: ${named(error.message)}`
    }
    clearTimeout(slow)
    set({ busy: false, trying: false })
  }

  /** Without a connection it goes on trying. The same cards count once, however often they arrive. */
  async function persist(send) {
    for (;;) {
      try {
        return await send()
      } catch (error) {
        if (!isLost(error)) throw error
        set({ trying: true })
        await new Promise(resolve => {
          addEventListener('online', resolve, { once: true })
          setTimeout(resolve, RETRY)
        })
      }
    }
  }

  async function leave() {
    const alone = match.status === 'waiting'
    if (!(await askToLeave(alone ? null : readout.rivalOf(match, me)))) return
    try {
      const next = await (alone ? player.cancel(match.match) : player.quit(match.match))
      if (alone && next.status === 'live') state.flash = 'A rival has just come in. The fight is on.'
      update(next)
    } catch (error) {
      set({ flash: `That did not work: ${error.message}` })
    }
  }

  /* ---------- the commands ---------- */

  function set(change) {
    Object.assign(state, change)
    draw()
  }

  /** Shows a change of the draft, or why it was not possible. */
  function show(problem, change) {
    if (problem) return set({ flash: problem })
    set(change)
    view?.trace()
  }

  function select(at) {
    if (at === state.pick && !state.swap) return
    // Without cards left, a cell only opens if there is a new card to change.
    const no = draft.find(at) || draft.left || !draft.gate ? '' : draft.refuse(at, 'jab')
    set({ pick: no ? null : at, swap: false, flash: no })
    // A locked card shakes its head.
    if (draft.below(at) && !draft.find(at)) $(`.cell[data-at="${at}"]`).classList.add('stuck')
  }

  async function changeQuestion(i, text) {
    const at = state.pick
    const answer = await askForQuestion(text, i + 1)
    const gate = draft.find(at)
    if (answer !== null && gate) show(i < gate.if.length ? draft.ask(at, i, answer) : draft.addQuestion(at, answer))
    $(`[data-f="ask-${i}"]`)?.focus({ preventScroll: true })
  }

  const commands = {
    select,
    /** A tap on the chosen card turns its pipe. */
    choose: at => (at === state.pick && !state.swap && kindAt(at) ? show(draft.spin(at)) : select(at)),
    look: at => set({ tab: 'mine', pick: draft.find(at) || draft.left || !draft.gate ? at : null }),
    take(kind, at = state.pick || draft.suggest()) {
      if (!at) return set({ flash: 'Tap the cell that this card should cover.' })
      show(draft.lay(at, kind), { pick: at, swap: false, tab: 'mine' })
    },
    carry: (from, to) => show(draft.carry(from, to), { pick: to }),
    takeBack: at => draft.find(at) && show(draft.takeBack(at), { swap: false }),
    back: () => commands.takeBack(state.pick),
    turn: (way, side) => show(draft.turn(state.pick, way, side)),
    point: (at, side) => kindAt(at) && kindAt(at) !== 'gate' && show(draft.turn(at, 'out', side), { pick: at }),
    rename: name => show(draft.rename(state.pick, name)),
    ask: i => changeQuestion(i, picked().if[i].test),
    more() {
      const asked = picked().if.map(branch => branch.test)
      return changeQuestion(asked.length, PRESETS.find(([, test]) => !asked.includes(test))[1])
    },
    dropQuestion: i => show(draft.dropQuestion(state.pick, i)),
    undo() {
      draft.undo()
      set({ swap: false })
    },
    swap: () => set({ swap: true }),
    /** Closes the card and says which cell it was. */
    done() {
      const at = state.pick || START
      set({ pick: null, swap: false })
      return at
    },
    open: tab => set({ tab }),
    group(group) {
      state.group = group
      for (const button of el.querySelectorAll('[data-group]'))
        button.classList.toggle('on', button.dataset.group === group)
    },
    async say() {
      const taunt = await askForTaunt(state.taunt)
      state.taunt = taunt
      remember()
      draw()
    },
    refresh: draw,
    try: tryIt,
    against,
    lock,
    leave,
    again: () => onAgain(),
  }
  const input = listen(el, { commands, canBuild, kindAt })

  setInterval(() => match && tick(), 500)
  for (const change of ['online', 'offline']) addEventListener(change, () => match && drawStatus())
  return {
    update,
    /** The rule card of a card on one of the boards. `x` says on whose, `i` which one. */
    explain({ i, x }) {
      const mine = x === 'mine'
      const cards = mine ? draft.board : match.boards[foe]
      const { round } = match
      return (
        cards[i] &&
        explainLaid({ card: cards[i], draft: mine ? draft : createDraft({ round, laid: cards }), round, mine })
      )
    },
    sit(seat) {
      me = seat
      foe = otherSeat(me)
      draft = null
    },
    /** Shows a line that is worth knowing until the player does something. */
    tell(news) {
      state.news = news
      drawStatus() // only the line, because a full redraw would swallow a tap that is on its way
    },
  }
}
