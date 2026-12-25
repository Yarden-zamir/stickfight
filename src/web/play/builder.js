// The deck builder: what a player sees and does between two rounds. It draws the match it is given with `update`,
// and sends nothing itself except the locked cards through `player`.
import { cleanCards, runRound } from '../../engine/index.js'
import { report } from '../../game/report.js'
import { esc, icon } from '../rules.js'
import { art } from './art.js'
import { drawBoard } from './board-view.js'
import { createDraft, isGate } from './draft.js'
import { makeDraggable } from './drag.js'
import { analyse, notes } from './insight.js'
import { ending, gateCard, hand, locked, moveCard, noteList, ready, showing } from './panel.js'
import { PRESETS } from './question.js'
import { askForQuestion } from './question-sheet.js'
import { opening, tally, verdict } from './verdict.js'
import { KIND, RULES, count, named, title } from './words.js'

const other = seat => (seat === 'a' ? 'b' : 'a')
const SOON = 60_000
const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
const nowhere = { read: () => undefined, write() {}, drop() {} }

/**
 * `me` is the seat of the visitor. `player` needs `lock` and `quit`. `onPreview` gets a round to show in the arena, or
 * null when it is out of date. `memory` keeps drafts for a closed tab, `now` is the clock of the match, and `onAgain`
 * starts the next fight.
 */
export function createBuilder({
  el,
  me,
  player,
  onPreview = () => {},
  memory = nowhere,
  now = Date.now,
  onAgain = () => {},
}) {
  const foe = other(me)
  let match = null
  let draft = null
  let view = null
  let state = {}
  let seen = ''

  el.innerHTML = `<header class="b-top"><h2></h2><span class="score"></span><span class="clock" role="timer"></span><button class="flag" data-act="quit" aria-label="Give up this fight">${icon('round')}<span class="roomy">Give up</span></button></header>
<div class="b-board"><div class="tabs" role="tablist" aria-label="What to look at"></div><div class="host" id="b-host" role="tabpanel"></div><div class="under"></div></div>
<div class="b-panel" data-panel></div>
<div class="b-bar"><p class="status" role="status"></p><div class="acts"></div></div>`
  const $ = selector => el.querySelector(selector)

  const fresh = () => ({
    pick: null,
    swap: false,
    tab: 'mine',
    group: 'attack',
    flash: '',
    verdict: null,
    sure: false,
    busy: false,
    taunt: state.taunt || '',
  })
  const phase = () => {
    if (match.status !== 'live') return match.status
    if (match.phase === 'show') return 'show'
    return match[me].ready ? 'locked' : 'choose'
  }
  const choosing = () => phase() === 'choose' || phase() === 'waiting'
  const rival = () => match[foe]?.name || 'nobody yet'
  const key = () => `draft:${match.match}`

  /* ---------- the match changes ---------- */

  function update(next) {
    const before = match
    match = next
    const round = match.round
    const same = [match.status, round, match.phase, match[me].ready, match[foe]?.ready, match[foe]?.name].join()
    if (!draft || draft.round !== round) {
      const saved = memory.read(key())
      state = fresh()
      const kept = saved?.round === round ? saved : { cards: [], taunt: '' }
      state.taunt = kept.taunt || ''
      draft = createDraft({ round, laid: match.boards[me], cards: legal(kept.cards, round), onChange: changed })
      if (round === 1 && !draft.cards.length) state.pick = 'A2'
    } else if (same === seen) return
    if (before && before.phase !== match.phase) state.busy = false
    seen = same
    if (match.status === 'done') memory.drop(key())
    draw()
    if (choosing() && draft.board.length) view?.trace()
  }

  const legal = (cards, round) => {
    try {
      return cleanCards(cards, round).map(({ round: _, ...card }) => card)
    } catch {
      return []
    }
  }

  function changed() {
    if (state.verdict) onPreview(null)
    Object.assign(state, { verdict: null, sure: false, flash: '' })
    remember()
  }
  const remember = () => memory.write(key(), { round: draft.round, cards: draft.cards, taunt: state.taunt })

  /** Runs a change of the draft, shows it, and says why if it was not possible. */
  function act(problem) {
    if (problem) state.flash = problem
    draw()
    if (!problem) view?.trace()
  }

  /* ---------- drawing ---------- */

  function draw() {
    if (dragging?.active) return
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset.f : null
    const scroll = $('[data-keep]')?.scrollLeft
    el.dataset.phase = phase()
    el.dataset.panel = panelName()
    drawTop()
    drawTabs()
    drawHost()
    const box = $('.b-panel')
    const subject = [panelName(), state.pick].join()
    const down = box.dataset.shows === subject ? box.scrollTop : 0
    box.innerHTML = panel()
    box.dataset.shows = subject
    box.scrollTop = down
    drawStatus()
    drawActs()
    if ($('[data-keep]') && scroll) $('[data-keep]').scrollLeft = scroll
    if (focus)
      (el.querySelector(`[data-f="${focus}"]`) || el.querySelector('.cell[tabindex="0"]'))?.focus({
        preventScroll: true,
      })
  }

  function drawTop() {
    const live = match.status !== 'done'
    const prize = (RULES.wedges_by_round[match.round - 1] || 0) + match.pot
    $('.b-top h2').innerHTML = live ? `Round ${match.round} <small>of ${RULES.rounds}</small>` : 'The fight is over'
    $('.score').innerHTML =
      `<span><i class="dot" style="background:var(--${me})"></i>You <b>${match[me].cheese}</b></span><i class="colon">:</i><span><b>${match[foe]?.cheese ?? 0}</b> <span class="foe">${esc(rival())}</span><i class="dot" style="background:var(--${foe})"></i></span>${live ? `<span class="roomy prize">${count(prize, 'wedge')} for this round</span>` : ''}`
    $('.flag').hidden = !live
    tick()
  }

  function tick() {
    const clock = $('.clock')
    const left = match.deadline ? Math.max(0, match.deadline - now()) : null
    clock.hidden = left === null || match.status === 'done'
    if (left === null) return
    const seconds = Math.ceil(left / 1000)
    const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    if (clock.textContent !== text) clock.textContent = text
    clock.classList.toggle('soon', left < SOON && phase() === 'choose')
    clock.setAttribute('aria-label', `${text} left`)
  }

  const lastRound = () => match.rounds.at(-1)
  function drawTabs() {
    const last = lastRound()
    const result = last && verdict(last, me).result
    const tabs = [
      ['mine', 'Your board'],
      ['rival', match.b ? "Rival's board" : null],
      ['last', last && `Round ${last.round}: ${{ win: 'won', lose: 'lost', draw: 'draw' }[result]}`, result],
    ].filter(([, text]) => text)
    $('.tabs').innerHTML = tabs
      .map(
        ([id, text, cls = '']) =>
          `<button role="tab" data-tab="${id}" data-f="tab-${id}" class="${cls}" aria-selected="${state.tab === id}" aria-controls="b-host" tabindex="${state.tab === id ? 0 : -1}">${text}</button>`,
      )
      .join('')
  }

  function drawHost() {
    const host = $('.host')
    const under = $('.under')
    view?.stop()
    view = null
    if (state.tab === 'last') {
      host.innerHTML = lastText()
      under.innerHTML = ''
      return
    }
    const live = state.tab === 'mine'
    const cards = live ? draft.board : match.boards[foe]
    const insight = analyse(cards)
    const lookup = live ? draft : createDraft({ round: match.round, laid: cards })
    view = drawBoard(host, {
      cards,
      draft: lookup,
      insight,
      round: match.round,
      pick: state.pick,
      next: draft.left ? draft.suggest() : null,
      live: live && choosing(),
    })
    under.innerHTML = live ? noteList(choosing() ? notes(cards, match.round) : []) : rivalText()
  }

  /** Their cards against the board that they can see, which is all that anybody knows now. */
  function rivalText() {
    if (!match.boards[foe].length)
      return `<p>${esc(rival())} has no cards yet. Both of you start with an empty board.</p>`
    const round = fight(match.boards[me])
    const [best] = tally(round, foe)
    const moves = runs(opening(round, foe))
    return `<p>Against your board from the last round they open with <b>${moves.join(', ')}</b>.${best ? ` Watch out for <b>${title(best[0])}</b>: it deals ${best[1]} damage over the round.` : ''} They add up to ${RULES.cards_per_round.later} cards that you cannot see yet.</p>`
  }

  /** "Sky Kick, 3× Jab Flurry" */
  function runs(moves) {
    const out = []
    for (const move of moves) {
      if (out.at(-1)?.move === move) out.at(-1).n++
      else out.push({ move, n: 1 })
    }
    return out.map(({ move, n }) => (n > 1 ? `${n}× ` : '') + title(move))
  }

  function lastText() {
    const last = lastRound()
    const { text, result } = verdict(last, me, true)
    const taunt = last.taunts?.[foe]
    return `<div class="last ${result}"><h3>${esc(text)}</h3>${last.winner ? `<p>${last.winner === me ? 'You take' : `${esc(rival())} takes`} ${count(last.prize + last.bonus, 'wedge')}.</p>` : ''}${taunt ? `<p class="says">${esc(rival())}: “${esc(taunt)}”</p>` : ''}<ul>${report(
      match,
      me,
    )
      .notes.map(note => `<li>${esc(plain(note))}</li>`)
      .join('')}</ul></div>`
  }
  const plain = note => named(note).replace(/ The path of those beats says why each card was passed\./, '')

  function panelName() {
    const where = phase()
    if (where === 'done') return 'done'
    if (!choosing()) return 'wait'
    const card = state.pick && draft.find(state.pick)
    if (card && !state.swap) return 'card'
    return draft.left || state.swap ? (state.summary ? 'ready' : 'hand') : 'ready'
  }

  function panel() {
    const card = state.pick && draft.find(state.pick)
    switch (panelName()) {
      case 'done':
        return ending({
          won: match.winner === me,
          lost: match.winner === foe,
          score: `${match[me].cheese} to ${match[foe]?.cheese ?? 0} wedges.`,
          reason: endReason(),
          again: match.house ? 'Fight the bot again' : 'Fight again',
        })
      case 'wait':
        return phase() === 'show'
          ? showing(rival())
          : locked({
              rival: rival(),
              late: match.deadline && match.deadline < now(),
              cards: draft.cards.length,
              live: !match.house,
            })
      case 'card':
        return isGate(card) ? gateCard({ draft, card }) : moveCard({ draft, card, rest: restOf(card) })
      case 'hand': {
        const at = state.pick
        const target = at || draft.suggest() || 'A2'
        return hand({
          at,
          covers: at && draft.top(at),
          current: card && (isGate(card) ? 'gate' : card.move),
          refuse: kind => draft.refuse(target, kind),
          group: state.group,
          left: draft.left,
          limit: draft.limit,
        })
      }
      default:
        return ready({ notes: notes(draft.board, match.round), taunt: state.taunt, left: draft.left })
    }
  }

  /** Beats of rest between two uses of this card if they are too few, else null. */
  function restOf(card) {
    if (match.round === 1) return null // one note says it for the whole first board
    const board = draft.board
    const beats = analyse(board).tired.get(board.findLastIndex(each => each.at === card.at))
    return beats ? beats - 1 : null
  }

  function endReason() {
    const { reason } = match
    if (!reason || /more cheese|damage/.test(reason)) return ''
    return `${reason[0].toUpperCase()}${reason.slice(1)}.`
  }

  function status() {
    if (state.flash) return ['warn', state.flash]
    if (state.verdict) return [state.verdict.result, state.verdict.text]
    const where = phase()
    if (where === 'done') return ['', '']
    if (where === 'show') return ['', 'The cards are on the table.']
    if (where === 'locked') return ['', `Waiting for ${rival()}.`]
    if (state.sure) return ['warn', `You can still lay ${count(draft.left, 'card')}. Press again to lock without.`]
    const warning = notes(draft.board, match.round).find(note => note.tone === 'warn')
    if (warning && draft.cards.length) return ['warn', warning.text]
    if (!draft.cards.length)
      return [
        '',
        match.round === 1
          ? 'The spark starts on A2. Each beat it plays one card, then follows the pipe.'
          : `Lay ${count(draft.limit, 'new card')}. They can cover old ones.`,
      ]
    if (where === 'waiting') return ['', 'Your board is safe. You can lock it when a rival is here.']
    if (draft.left)
      return [
        '',
        `${count(draft.left, 'card')} left. ${draft.suggest() ? 'Tap the cell with the plus.' : 'Tap a card to cover it, or an empty cell.'}`,
      ]
    return ['good', 'All cards are laid. Try it, or lock in.']
  }

  function drawStatus() {
    const [tone, text] = status()
    const line = $('.status')
    line.className = `status ${tone}`
    if (line.textContent !== text) line.textContent = text
  }

  function drawActs() {
    const box = $('.acts')
    box.hidden = !choosing()
    box.innerHTML = `<button data-act="undo" data-f="undo" ${draft.canUndo ? '' : 'disabled'}>Undo</button><button data-act="try" data-f="try" ${draft.board.length ? '' : 'disabled'}>Try it</button><button class="go" data-act="lock" data-f="lock" ${state.busy || phase() === 'waiting' ? 'disabled' : ''}>${state.busy ? 'Locking...' : phase() === 'waiting' ? 'No rival yet' : state.sure ? 'Lock anyway' : 'Lock in'}</button>`
  }

  /* ---------- trying and locking ---------- */

  /** The round between my cards and the rival's, as last seen. Sides stay as they are in the match. */
  function fight(mine) {
    const decks = me === 'a' ? { a: mine, b: match.boards.b } : { a: match.boards.a, b: mine }
    return { ...runRound(decks.a, decks.b, match.round, { explain: true }), decks }
  }

  function tryIt() {
    const board = [...match.boards[me], ...cleanCards(draft.cards, match.round)]
    const round = fight(board)
    const said = verdict(round, me)
    if (!match.boards[foe].length)
      said.text = `Against an empty board: ${said.text[0].toLowerCase()}${said.text.slice(1)}`
    Object.assign(state, { verdict: said, flash: '', sure: false })
    draw()
    const prize = RULES.wedges_by_round[match.round - 1] + match.pot
    const cheese = { a: match.a.cheese, b: match.b?.cheese ?? 0 }
    onPreview({ ...round, prize, bonus: round.ko ? RULES.ko_bonus : 0, taunts: { a: '', b: '' }, cheese })
  }

  async function lock() {
    if (state.busy) return
    if (draft.left && !state.sure) {
      state.sure = true
      state.flash = ''
      return draw()
    }
    Object.assign(state, { busy: true, sure: false, flash: '', pick: null, tab: 'mine' })
    onPreview(null)
    remember()
    draw()
    const { round } = draft
    try {
      const next = await player.lock(match.match, draft.cards, state.taunt, { round })
      state.taunt = ''
      if (next) update(next)
    } catch (error) {
      state.flash = `Not locked: ${named(error.message)}`
    }
    state.busy = false
    draw()
  }

  function giveUp() {
    const dialog = document.createElement('dialog')
    dialog.className = 'question small'
    const waiting = match.status === 'waiting'
    dialog.innerHTML = `<form method="dialog"><h2>${waiting ? 'Leave the ring?' : 'Give up this fight?'}</h2><p>${waiting ? 'Nobody has come yet, so nothing is lost.' : `<bdi>${esc(rival())}</bdi> gets the Big Cheese.`}</p><footer><button value="">Keep fighting</button><button value="quit" class="danger">${waiting ? 'Leave' : 'Give up'}</button></footer></form>`
    dialog.addEventListener('keydown', event => event.stopPropagation())
    dialog.addEventListener('close', async () => {
      dialog.remove()
      if (dialog.returnValue !== 'quit') return
      try {
        const next = waiting ? await player.cancel(match.match) : await player.quit(match.match)
        if (waiting && next?.status === 'live') state.flash = 'A rival has just come in. The fight is on.'
        if (next) update(next)
      } catch (error) {
        state.flash = `That did not work: ${error.message}`
        draw()
      }
    })
    document.body.append(dialog)
    dialog.showModal()
  }

  /* ---------- input ---------- */

  /** Puts a card from the hand on the chosen cell, or where it does the most when none is chosen. */
  function take(kind, at = state.pick || draft.suggest()) {
    if (!at) return act('Tap the cell that this card should cover.')
    const problem = draft.lay(at, kind)
    if (!problem) Object.assign(state, { pick: at, swap: false, summary: false })
    act(problem)
  }

  function choose(at) {
    if (!choosing()) return
    const card = draft.find(at)
    if (at === state.pick && card && !isGate(card) && !state.swap) return act(draft.spin(at))
    Object.assign(state, { pick: at, swap: false, flash: '', summary: false })
    if (!card && !draft.left) {
      state.pick = null
      state.flash = draft.refuse(at, 'jab')
    }
    draw()
  }

  async function changeQuestion(i, text) {
    const at = state.pick
    const answer = await askForQuestion(text, i + 1)
    if (answer !== null && draft.find(at))
      act(i < draft.find(at).if.length ? draft.ask(at, i, answer) : draft.addQuestion(at, answer))
    el.querySelector(`[data-f="ask-${i}"]`)?.focus({ preventScroll: true })
  }

  const actions = {
    undo: () => {
      draft.undo()
      if (state.pick && !draft.find(state.pick)) state.swap = false
      draw()
    },
    try: tryIt,
    lock,
    quit: giveUp,
    again: () => onAgain(),
    done: () => {
      Object.assign(state, { pick: null, swap: false })
      draw()
    },
    hand: () => {
      state.summary = false
      draw()
    },
    swap: () => {
      state.swap = true
      draw()
    },
    back: () => {
      const at = state.pick
      state.swap = false
      act(draft.takeBack(at))
    },
    more: () => {
      const asked = draft.find(state.pick).if.map(branch => branch.test)
      return changeQuestion(asked.length, PRESETS.find(([, test]) => !asked.includes(test))[1])
    },
  }

  el.addEventListener('click', event => {
    const cell = event.target.closest('.host .cell')
    if (cell && state.tab === 'mine') return choose(cell.dataset.at)
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const { act: action, take: kind, group, way, go, ask, drop, tab, look } = button.dataset
    if (action) return actions[action]?.()
    if (kind) return take(kind)
    if (group) {
      state.group = group
      const strip = $('.hand0')
      const fan = $(`[data-fan="${group}"]`)
      for (const each of el.querySelectorAll('[data-group]')) each.classList.toggle('on', each === button)
      return strip.scrollTo({
        left: fan.offsetLeft - strip.offsetLeft,
        top: fan.offsetTop - strip.offsetTop,
        behavior: 'smooth',
      })
    }
    if (way !== undefined) return act(draft.turn(state.pick, /^\d$/.test(way) ? Number(way) : way, go))
    if (ask !== undefined) return changeQuestion(Number(ask), draft.find(state.pick).if[ask].test)
    if (drop !== undefined) return act(draft.dropQuestion(state.pick, Number(drop)))
    if (tab) {
      state.tab = tab
      return draw()
    }
    if (look) {
      state.tab = 'mine'
      state.pick = look
      draw()
    }
  })

  el.addEventListener('input', event => {
    if (!('taunt' in event.target.dataset)) return
    state.taunt = event.target.value
    remember()
  })
  el.addEventListener('change', event => {
    if ('name' in event.target.dataset) act(draft.rename(state.pick, event.target.value))
  })

  el.addEventListener('keydown', event => {
    event.stopPropagation() // the arena listens for arrows, space and digits
    const typing = event.target.matches('input, textarea, select')
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !typing && choosing()) {
      event.preventDefault()
      return actions.undo()
    }
    if (typing) return
    const side = ARROWS[event.key]
    const cell = event.target.closest('.cell')
    if (cell && choosing()) return cellKey(event, cell, side)
    if (side && event.target.matches('[role="tab"]')) return step(event, '[role="tab"]', side)
    if (side && event.target.matches('.tile')) return step(event, '.tile', side)
    if (event.key === 'Escape' && choosing()) {
      event.preventDefault()
      const at = state.pick
      actions.done()
      el.querySelector(`[data-f="cell-${at || 'A2'}"]`)?.focus()
    }
  })

  function step(event, selector, side) {
    const all = [...el.querySelectorAll(selector)].filter(each => each.offsetParent)
    const by = side === 'left' || side === 'up' ? -1 : 1
    event.preventDefault()
    const next = all[(all.indexOf(event.target) + by + all.length) % all.length]
    if (next.matches('[role="tab"]')) next.click()
    el.querySelector(`[data-f="${next.dataset.f}"]`)?.focus()
  }

  function cellKey(event, cell, side) {
    const { at } = cell.dataset
    if (side && event.shiftKey) {
      event.preventDefault()
      const card = draft.find(at)
      if (!card) return
      state.pick = at
      return act(isGate(card) ? '' : draft.turn(at, 'out', side))
    }
    if (side) {
      event.preventDefault()
      const x = at.charCodeAt(0) + (side === 'left' ? -1 : side === 'right' ? 1 : 0)
      const y = Number(at[1]) + (side === 'up' ? -1 : side === 'down' ? 1 : 0)
      const next = el.querySelector(`[data-f="cell-${String.fromCharCode(x)}${y}"]`)
      if (!next) return
      cell.tabIndex = -1
      next.tabIndex = 0
      return next.focus()
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      state.tab = 'mine'
      if (at !== state.pick) choose(at)
      const first = el.querySelector(
        '.b-panel .tile[aria-pressed="true"], .b-panel .tile, .b-panel [data-way][aria-pressed="true"]',
      )
      return first?.focus()
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && draft.find(at)) {
      event.preventDefault()
      return act(draft.takeBack(at))
    }
  }

  const dragging = makeDraggable(el, {
    take(target) {
      if (!match || !choosing()) return null
      const tile = target.closest('.tile')
      if (tile) return { what: { kind: tile.dataset.take }, face: ghost(tile.dataset.take) }
      const cell = target.closest('.cell.mine')
      const card = cell && draft.find(cell.dataset.at)
      return card ? { what: { from: card.at }, face: ghost(isGate(card) ? 'gate' : card.move) } : null
    },
    over(what, element) {
      const at = element?.closest('.cell')?.dataset.at
      for (const cell of el.querySelectorAll('.cell')) cell.classList.toggle('drop', cell.dataset.at === at)
    },
    drop({ kind, from }, element) {
      const at = element?.closest('.cell')?.dataset.at
      if (at && kind) return take(kind, at)
      if (at && from) {
        state.pick = at
        return act(draft.carry(from, at))
      }
      draw()
    },
  })
  const ghost = kind =>
    `<div class="bc k-${kind === 'gate' ? 'gate' : KIND[kind]}"><b>${kind === 'gate' ? 'Gate' : title(kind)}</b>${kind === 'gate' ? icon('gate') : art(kind)}</div>`

  setInterval(() => match && tick(), 500)
  return { update }
}
