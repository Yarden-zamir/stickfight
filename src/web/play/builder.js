// The deck builder: what a player sees and does between two rounds. It draws the match it is given with `update`,
// and sends nothing itself except the locked cards through `player`. This file holds the state and the commands.
import { START, cleanCards, isGate, otherSeat } from '../../engine/index.js'
import { icon } from '../rulebook/index.js'
import { drawBoard } from './board-view.js'
import { createDraft } from './draft.js'
import { listen } from './input.js'
import { analyse, notes } from './insight.js'
import { createClock } from './clock.js'
import { persist } from './delivery.js'
import { askForTaunt, askToLeave } from './dialogs.js'
import { askForGate } from './gate-sheet.js'
import {
  buttons,
  ending,
  explainBy,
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
import { duels, wheel } from './scoreboard.js'
import * as readout from './readout.js'
import { isKnown } from './sparring.js'
import { createTrial } from './trial.js'
import { named } from './words.js'

const SOON = 60_000
const SURE = 700 // the second click of a double click is not an answer
const TICK = 500
const HIDDEN = 14_000 // nobody looks at the page, and its timers may come late: lock this much earlier
const GLANCE = 3000 // but not at once, because a player may only have looked away

const nowhere = { read: () => undefined, write() {}, drop() {} }

/** What the player is doing besides the draft. It starts anew every round. */
const FRESH = {
  pick: null,
  swap: false,
  tab: 'mine',
  group: 'attack',
  flash: '', // why something did not work
  news: '', // something worth knowing, until the next change
  held: null, // a card or the gate that still needs a cell
  sure: 0, // when the player was asked whether to lock without all cards
  busy: false,
  trying: false, // locking without a connection
}

/**
 * `me` is the seat of the visitor. `player` needs `lock`, `quit` and `cancel`. `onPreview` gets a round to show in the
 * arena, or null when it is out of date, and `onHold` pauses it. `memory` keeps drafts for a closed tab, `now` is the clock of the match, and
 * `onAgain` starts the next fight. When two players share the device, `sit` gives the builder to the other one.
 */
export function createBuilder({
  el,
  me: first,
  player,
  onPreview = () => {},
  onHold = () => {},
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
  let told = 0 // the round in which the player heard that the rival is done
  let newsRead = false // the news has been on screen, so the next change may take it away
  let alarm = 0
  let hiddenAt = document.hidden ? Date.now() : 0
  const clock = createClock({ memory, now })
  const trial = createTrial({
    el,
    memory,
    scene: () => ({ match, me, draft }),
    onPreview,
    onHold,
    onTest: () => Object.assign(state, { flash: '', sure: 0 }),
    onOpen: () => Object.assign(state, { pick: null, tab: 'mine' }),
    draw: () => draw(),
  })

  el.innerHTML = `<header class="b-top"><a class="home" href="/" aria-label="The Big Cheese, to the lobby">🧀</a><h2></h2><span class="score"></span><span class="clock" role="timer"></span><button class="flag" data-act="leave" aria-label="Give up this fight">${icon('round')}<span class="roomy">Give up</span></button></header>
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
    if (next.rules !== match?.rules) explainBy(next.rules)
    match = next
    const { round } = match
    const news = [match.status, round, match.phase, match[me].ready, match[foe]?.ready, match[foe]?.name].join()
    if (draft?.round !== round) beginRound(round)
    else if (news === seen) return
    seen = news
    if (told !== round && readout.rivalWaits(match, me)) {
      told = round
      state.news = readout.waitsText(match, me)
    }
    if (match.status === 'done') {
      memory.drop(key())
      clock.drop(match)
    }
    draw()
    arm()
    if (canBuild() && draft.board.length) view?.trace()
  }

  function beginRound(round) {
    const saved = memory.read(key())
    const kept = saved?.round === round ? saved : { cards: [], taunt: '' }
    draft = draftOf(kept.cards)
    trial.reset()
    clock.wind(match, me)
    state = { ...FRESH, taunt: kept.taunt || '', pick: draft.board.length ? null : START }
  }

  /** The new cards of this round. They stay as they are while they are on their way, whatever a finger still drags. */
  const draftOf = cards =>
    createDraft({
      round: match.round,
      laid: match.boards[me],
      cards: legal(cards, match.round),
      onChange: changed,
      isOpen: () => canBuild() && !state.busy,
    })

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
    trial.drop()
    Object.assign(state, { sure: 0, flash: '', held: null, ...(newsRead && { news: '' }) })
    newsRead = false
    remember()
  }

  /* ---------- drawing ---------- */

  function draw() {
    if (input.dragging()) return
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset.f : null
    el.dataset.phase = phase()
    el.toggleAttribute('data-bench', benching())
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
      level: trial.level(),
      known: isKnown(match, me),
    })
    tick()
    if (focus) ($(`[data-f="${focus}"]`) || $('.cell[tabindex="0"]'))?.focus({ preventScroll: true })
  }

  function tick() {
    const face = $('.clock')
    const time = clock.left(match, phase() === 'choose')
    face.hidden = time === null || match.status === 'done'
    if (face.hidden) return
    if (phase() === 'choose' && !clock.waits && time <= early()) timeIsUp()
    const text = readout.clockText(Math.max(0, time))
    if (face.textContent === text) return
    face.textContent = text
    face.classList.toggle('soon', time < SOON && phase() === 'choose')
    face.setAttribute('aria-label', `${text} left`)
  }

  /** How long before the end of an online turn the cards go out. */
  const early = () => (match.deadline && hiddenAt && Date.now() - hiddenAt >= GLANCE ? HIDDEN : 0)

  /** A hidden page gets its regular ticks as rarely as once a minute, but one long timer comes on time. */
  function arm() {
    clearTimeout(alarm)
    if (!match?.deadline || phase() !== 'choose') return
    const left = clock.left(match, true)
    const wait = hiddenAt ? Math.min(left, Math.max(hiddenAt + GLANCE - Date.now(), left - HIDDEN)) : left
    alarm = setTimeout(tick, Math.max(0, wait) + 20)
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
      use: mine && benching() ? trial.tried.use : undefined,
    })
    $('.under').innerHTML = mine
      ? noteList(canBuild() && !allLaid() && !benching() ? otherNotes() : [])
      : readout.rivalText(match, me)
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
    const beats = $('.beats')?.scrollLeft
    const subject = [phase(), state.pick, state.swap, !!card, trial.open].join()
    const down = box.dataset.subject === subject ? box.scrollTop : 0
    box.innerHTML = panel(card)
    box.dataset.subject = subject
    box.scrollTop = down
    if (strip && $('.hand0')) $('.hand0').scrollLeft = strip
    if ($('.beats')) showBeat(beats ?? 0)
  }

  /** Keeps the strip of beats where it was, but the chosen beat in sight. */
  function showBeat(from) {
    const strip = $('.beats')
    const { offsetLeft, offsetWidth } = strip.querySelector('[aria-pressed="true"]')
    const at = offsetLeft - strip.offsetLeft
    strip.scrollLeft = Math.max(at + offsetWidth * 2 - strip.clientWidth, Math.min(from, at - offsetWidth))
  }

  /** Then the panel has room for the notes, and they are not under the board. */
  const allLaid = () => !draft.left && !state.swap && !picked() && !benching()

  const benching = () => trial.open && !!trial.tried && canBuild()

  function panel(card) {
    const rival = readout.nameTag(readout.rivalOf(match, me))
    if (benching()) return trial.panel(rival)
    if (phase() === 'done')
      return ending(
        match.couch ? readout.neutral(match) : readout.outcome(match, me),
        match.house ? 'Fight the bot again' : 'Fight again',
        match.b ? wheel(match) : '',
        duels(match, seat => readout.callOf(match, me, seat)),
      )
    if (phase() === 'show') return showing()
    if (phase() === 'locked')
      return locked({
        rival,
        late: match.deadline && match.deadline < now(),
        cards: draft.cards.length,
        live: !match.house,
      })
    if (card && !state.swap)
      return isGate(card) ? gateCard({ draft, card, note: trial.tried?.note }) : moveCard({ draft, card, rest: rest() })
    if (allLaid()) return ready({ notes: otherNotes(), free: !draft.gate })
    const at = state.pick
    const target = at || draft.suggest() || START
    return hand({
      at,
      covers: at && draft.top(at),
      current: at ? kindAt(at) : state.held,
      refuse: kind => draft.refuse(target, kind),
      group: state.group,
      left: draft.left,
      limit: draft.limit,
    })
  }

  /** Beats of rest between two uses of the chosen card if they are too few, else null. */
  function rest() {
    if (match.round === 1) return null // a first board is too small for any rest
    const { top, tired } = analyse(draft.board)
    const beats = tired.get(top.get(state.pick))
    return beats ? beats - 1 : null
  }

  function drawStatus() {
    const [tone, text] = readout.status({ match, me, draft, state: { ...state, verdict: trial.verdict } })
    const line = $('.status')
    line.className = `status ${tone}`
    newsRead ||= !!state.news && text === state.news
    if (line.textContent !== text) line.textContent = text // a new text is read aloud, the same one is not
  }

  /* ---------- locking and leaving ---------- */

  /** The time of this turn is over: whatever lies on the board is locked. */
  function timeIsUp() {
    if (state.busy || state.late) return
    state.late = true // once, so a refusal can still be read
    for (const dialog of document.querySelectorAll('dialog.question[open]:not(.pass)')) dialog.close()
    // Another tab may show this match too. The last change of the player counts, not the tab that wakes up first.
    const saved = memory.read(key())
    if (saved?.round === draft.round) {
      draft = draftOf(saved.cards)
      state.taunt = saved.taunt || ''
    }
    send()
  }

  async function lock() {
    if (state.busy || Date.now() - state.sure < SURE) return
    if (draft.left && !state.sure) return set({ sure: Date.now(), flash: '' })
    await send()
  }

  async function send() {
    remember()
    onPreview(null)
    trial.drop()
    set({ busy: true, sure: 0, flash: '', news: '', held: null, pick: null, tab: 'mine' })
    const { round } = draft
    const lockIn = () => player.lock(match.match, draft.cards, state.taunt, { round, seat: me })
    try {
      update(await persist(lockIn, () => set({ trying: true })))
    } catch (error) {
      state.flash = `Not locked: ${named(error.message)}`
    }
    set({ busy: false, trying: false })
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
    if (trial.open) trial.end()
    const { held } = state
    if (held) {
      const no = draft.refuse(at, held)
      return show(no || draft.lay(at, held), { pick: at, swap: false, held: null })
    }
    if (at === state.pick && !state.swap) return
    // Without cards left, a cell only opens if there is a new card to change.
    const no = draft.find(at) || draft.left || !draft.gate ? '' : draft.refuse(at, 'jab')
    set({ pick: no ? null : at, swap: false, flash: no })
    // A locked card shakes its head.
    if (draft.below(at) && !draft.find(at)) $(`.cell[data-at="${at}"]`).classList.add('stuck')
  }

  /** The gate as a sentence. It lays the gate and its two moves in one step. */
  async function makeGate() {
    const at = state.pick && !draft.find(state.pick) ? state.pick : null
    state.held = null
    const plan = await askForGate(draft, at)
    if (!plan || !canBuild()) return
    if (plan !== 'by hand') return show(draft.layPlan(plan.cards), { pick: plan.at, swap: false, tab: 'mine' })
    const spot = state.pick || draft.suggest()
    if (!spot) return hold('gate')
    show(draft.lay(spot, 'gate'), { pick: spot, swap: false, tab: 'mine' })
  }

  /** The pipes lead to no empty cell, so the player has to say where it goes. */
  const hold = kind => set({ held: kind === state.held ? null : kind, flash: '', tab: 'mine' })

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
    take(kind, onto) {
      if (kind === 'gate' && !onto) return makeGate()
      const at = onto || state.pick || draft.suggest()
      if (!at) {
        const no = draft.refuse(START, kind)
        return no ? set({ flash: no }) : hold(kind)
      }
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
    /** Closes the test or the card, and says where the focus belongs then. */
    done() {
      if (trial.open) {
        trial.end()
        return 'try'
      }
      const at = state.pick || draft.suggest() || START
      set({ pick: null, swap: false, held: null })
      return `cell-${at}`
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
    ...trial.commands,
    lock,
    leave,
    again: () => onAgain(),
  }
  const input = listen(el, { commands, canBuild, kindAt })

  setInterval(() => {
    if (!match) return
    clock.tick(canBuild() && !el.hidden && !document.hidden)
    tick()
  }, TICK)
  document.addEventListener('visibilitychange', () => {
    hiddenAt = document.hidden ? Date.now() : 0
    arm()
  })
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
    endTest: () => trial.tried && trial.end(),
    /** The player at this device has it now, so their time runs. */
    begin() {
      clock.begin()
      tick()
    },
    sit(seat) {
      me = seat
      foe = otherSeat(me)
      draft = null
    },
    /** Shows a line that is worth knowing until the player does something. */
    tell(news) {
      state.news = news
      if (match) drawStatus() // only the line, because a full redraw would swallow a tap that is on its way
    },
    /** For somebody at the keyboard: where the next thing to do is, or what there is to know. */
    focus: () => $('.cell[tabindex="0"], [data-f="said"]')?.focus({ preventScroll: true }),
  }
}
