// One match on screen: the arena, and for a player the deck builder below it. One watcher feeds both.
import { VERSION } from '../engine/index.js'
import { isPractice, turnOf } from '../game/practice.js'
import { arena } from './arena/index.js'
import { createBuilder } from './play/builder.js'
import { copyText, promptFor } from './prompt.js'
import { nameTag } from './play/readout.js'
import { esc } from './rulebook/index.js'
import {
  begin,
  beginCouch,
  fighter,
  fights,
  forgetful,
  isOutdated,
  ledger,
  mine,
  player,
  playerOf,
  reopened,
  roomLink,
  source,
  turnTime,
} from './session.js'

const $ = id => document.getElementById(id)
const SLOW = 4000 // after this long without an answer the page says why nothing happens
const REOPEN = 6 // how often an invitation opens again by itself while its page stays open

/** Nobody has ever fought under this address, at least not on this device. */
function noSuchFight(id) {
  if (isPractice(id)) $('nowhy').textContent = 'This fight is only on the device where it was fought.'
  document.title = 'No such fight | The Big Cheese'
  $('offline').hidden = true
  $('arena').hidden = true
  $('nofight').hidden = false
}

/** How far a match is, so that a slow answer never turns it back. */
const progress = match =>
  (match.status === 'done' ? 1e6 : match.status === 'waiting' ? 0 : 1) +
  match.rounds.length * 10 +
  (match.phase === 'show' ? 4 : 0) +
  (match.a?.ready ? 1 : 0) +
  (match.b?.ready ? 1 : 0)

/** Lets several parts of the page follow one match with one connection. */
function shareWatch(id) {
  const listeners = new Set()
  let last = null
  let running = null
  const push = match => {
    $('offline').hidden = true
    if (!match || (last && progress(match) < progress(last))) return
    last = match
    for (const listener of listeners) listener(match)
  }
  return {
    push,
    watch(_, onChange, { signal, onError } = {}) {
      listeners.add(onChange)
      signal?.addEventListener('abort', () => listeners.delete(onChange))
      if (last) onChange(last)
      running ??= source.watch(id, push, {
        onError(error) {
          if (!last) $('offline').hidden = false // later the builder says so, or the fight simply plays on
          onError?.(error)
        },
      })
      return running
    },
    read: async () => last ?? source.read(id),
  }
}

/** The seat of this visitor, or null. Without a connection nobody knows, and a player must not become a spectator. */
async function seatOf(id) {
  const show = lost => {
    $('offline').hidden = !lost
    $('arena').hidden = lost // an empty ring with dead buttons says nothing
  }
  const lost = () => show(true)
  const slow = setTimeout(lost, navigator.onLine ? SLOW : 0)
  try {
    for (;;) {
      try {
        return await playerOf(id).seat(id)
      } catch (error) {
        if (error.code === 'missing') return null
        lost()
        await new Promise(resolve => setTimeout(resolve, SLOW))
      }
    }
  } finally {
    clearTimeout(slow)
    show(false)
  }
}

/** Puts HTML into the strip above the board, unless it is there already. */
function fill(strip, html) {
  strip.hidden = false
  if (strip.dataset.html === html) return
  strip.dataset.html = html
  strip.innerHTML = html
}

const sendButtons = (cls = '') =>
  `<button class="${cls}" data-link>Copy the link</button>${navigator.share ? '<button data-share>Share</button>' : ''}`

/** Copies or shares an address, if one of `sendButtons` was pressed. */
async function send({ button, url, text }) {
  if (button.dataset.share !== undefined) return navigator.share({ title: 'The Big Cheese', text, url }).catch(() => {})
  if (button.dataset.link !== undefined)
    button.textContent = (await copyText(url)) ? 'Copied. Send it' : `Copy it here: ${url}`
}

const fightLink = id => `${location.origin}/m/${id}`
const SEND = 'Watch this stickman fight'

/** Who only watches can take part from here: in this fight while it waits, otherwise in one of their own. */
function inviteSpectator(id, shared, strip) {
  strip.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    const { bot, ring } = button.dataset
    if (bot === undefined && ring === undefined) return send({ button, url: fightLink(id), text: SEND })
    button.disabled = true
    begin(bot === undefined ? '' : null).catch(error => {
      console.error(error)
      button.disabled = false
      button.textContent = 'That did not work. Try again'
    })
  })
  shared
    .watch(id, match => {
      const bot = '<button data-bot>Fight the bot</button>'
      if (match.status !== 'waiting' && match.b)
        fill(
          strip,
          `<p><b>Want a fight of your own?</b></p><span class="go2">${bot.replace('<button', '<button class="go"')}${sendButtons()}</span>`,
        )
      else if (match.status === 'waiting' && !match.private && match.rules === VERSION)
        fill(
          strip,
          `<p><b>${nameTag(match.a.name)} needs a rival.</b></p><span class="go2"><button class="go" data-ring>Fight a stranger</button>${bot}</span>`,
        )
      else if (match.status === 'waiting')
        fill(
          strip,
          `<p><b>${nameTag(match.a.name)} waits for a friend.</b> If that is you, ask for the link that starts with ${esc(location.host)}/?room=</p><span class="go2">${bot}</span>`,
        )
      else fill(strip, `<p><b>Nobody came to this fight.</b></p><span class="go2">${bot}</span>`)
    })
    .catch(() => {})
}

export async function openMatch(id) {
  let me = await seatOf(id)
  const shared = shareWatch(id)
  const seats = playerOf(id)
  const stage = arena(id, { source: shared, me })
  shared.watch(id, () => {}).catch(error => error.code === 'missing' && noSuchFight(id))

  const el = $('play')
  const strip = document.createElement('div')
  strip.className = 'strip'
  strip.hidden = true
  el.before(strip)
  if (!me) {
    inviteSpectator(id, shared, strip)
    // The strip lies below the controls. After the finale it is the next thing to do, so it comes into view.
    // Not for somebody who has scrolled down to read the log.
    stage.onPhase(phase => phase === 'end' && scrollY < 10 && strip.scrollIntoView({ block: 'nearest' }))
    return
  }
  document.body.classList.add('seated')

  let match = null
  let shown = null // how many rounds the player has watched or skipped
  let byKeys = false // the last thing that the player used is the keyboard
  addEventListener('keydown', () => (byKeys = true), true)
  addEventListener('pointerdown', () => (byKeys = false), true)

  /** Shows a simulated round in the arena, or null to go back to the match. On a phone it lies over the page. */
  function preview(round, options) {
    document.body.classList.toggle('previewing', !!round)
    if (round) stage.preview(round, options)
    else stage.stopPreview()
  }
  const shut = document.createElement('button')
  shut.className = 'shut'
  shut.setAttribute('aria-label', 'Close the preview')
  shut.textContent = '×'
  shut.onclick = () => (preview(null), builder.endTest())
  $('player').append(shut)

  /** The arena recolors the fighter on the right when both look alike. Without a word that is confusing. */
  function newColor() {
    const worn = $('arena').style.getPropertyValue('--b').trim()
    if (match.rounds.length > 1 || !worn || worn.toLowerCase() === match.b.color.toLowerCase()) return ''
    return match.couch
      ? `${nameTag(match.b.name)} wears a new color, because yours are alike.`
      : `${me === 'b' ? 'You wear' : 'Your rival wears'} a new color, because yours were alike.`
  }

  /** What had the focus is gone when the page changes between the fight and the cards. The keyboard goes on from here. */
  function keepFocus() {
    if (!byKeys || document.querySelector('dialog[open]')) return
    const { activeElement } = document
    if (activeElement !== document.body && activeElement?.getClientRects().length) return
    if (el.hidden) strip.querySelector('p').focus({ preventScroll: true })
    else builder.focus()
  }

  /** Takes an open match back. If a rival came in at the same moment, the match is on and comes back `live`. */
  async function stopWaiting() {
    const next = await player.cancel(id)
    shared.push(next)
    return next
  }

  const builder = createBuilder({
    el,
    me,
    memory: mine,
    now: isPractice(id) ? Date.now : () => ledger.now(),
    player: {
      lock: async (...args) => {
        const next = await seats.lock(...args)
        shared.push(next)
        return next
      },
      quit: async () => {
        const next = await seats.quit(id)
        shared.push(next)
        return next
      },
      cancel: stopWaiting,
    },
    onPreview: preview,
    onHold: stage.holdPreview,
    onAgain: () => (match.couch ? beginCouch({ name: match.b.name, color: match.b.color }) : begin(fights.room(id))),
  })

  /* ---------- two players on one device ---------- */

  const pass = document.createElement('dialog')
  pass.className = 'question small pass'
  pass.addEventListener('cancel', event => event.preventDefault())
  pass.addEventListener('keydown', event => event.stopPropagation()) // the arena listens for keys too
  let holder = '' // the round and seat of whoever said that they hold the device

  /** Covers the page until the next player has the device, so nobody sees the cards of the other. */
  function passTo(seat) {
    const turn = `${match.round}${seat}`
    if (holder === turn || pass.open) return
    if (me !== seat || !holder) {
      me = seat
      builder.sit(seat)
    }
    preview(null)
    const name = nameTag(match[seat].name)
    const other = nameTag(match[seat === 'a' ? 'b' : 'a'].name)
    const second = match.a.ready || match.b.ready
    pass.innerHTML = `<form method="dialog"><h2>${second ? `Pass the device to ${name}` : `Round ${match.round}: ${name} goes first`}</h2><p>${second ? `The cards of ${other} are locked and hidden.` : `${other}, look away until your turn.`}</p><footer><button class="go" value="yes" disabled>I am ${name}</button></footer></form>`
    pass.returnValue = ''
    pass.onclose = () => {
      if (pass.returnValue !== 'yes') return pass.showModal() // a second Escape closes any dialog
      holder = turn
      pass.remove()
      builder.begin()
      keepFocus()
    }
    document.body.append(pass)
    pass.showModal()
    // The second tap of a double tap on "Lock in" is not an answer either.
    setTimeout(() => {
      const button = pass.querySelector('button')
      button.disabled = false
      button.focus()
    }, 700)
  }

  stage.explainLaidWith(builder.explain)
  forgetful.then(() =>
    builder.tell('This browser is out of room to save. Keep this page open until the fight is over.'),
  )

  /** Either a round plays and the arena is large, or the player builds and the board is. */
  function arrange() {
    if (!match) return
    const unseen = match.rounds.length > shown
    const mode = unseen ? 'watch' : 'build'
    if (document.body.dataset.mode !== mode) scrollTo({ top: 0 }) // the fight and the board both start at the top
    document.body.dataset.mode = mode
    el.hidden = unseen
    strip.hidden = !unseen
    if (unseen) {
      const round = match.rounds.length
      const over = match.status === 'done'
      fill(
        strip,
        `<p tabindex="-1">${over ? 'The last round.' : newColor() || `Round ${round} is on.`}</p><button class="go" data-skip>${over ? 'Show the result' : match.couch ? 'Skip to the cards' : 'Skip to my cards'}</button>`,
      )
    } else {
      if (match.status === 'waiting') invitation()
      if (match.status === 'done' && match.b && !isPractice(id))
        fill(
          strip,
          `<p><b>Send this fight on.</b> Anyone with the link can watch it.</p><span class="go2">${sendButtons()}</span>`,
        )
      if (match.couch && match.status === 'live') passTo(turnOf(match))
      builder.update(match)
    }
    entitle(unseen)
    keepFocus()
  }

  /** The tab says when it is worth coming back. */
  function entitle(unseen) {
    const names = match.b ? `${match.a.name} vs ${match.b.name}` : ''
    const turn = !unseen && match.status === 'live' && !match.couch && !match[me].ready && match.phase === 'seal'
    const what = match.status === 'waiting' ? 'Waiting for a rival' : turn ? `Your turn: ${names}` : names
    document.title = what ? `${what} | The Big Cheese` : 'The Big Cheese'
  }

  function seenAll() {
    if (!match || shown >= match.rounds.length) return
    shown = match.rounds.length
    arrange()
  }

  strip.addEventListener('click', async event => {
    const button = event.target.closest('button')
    if (!button) return
    const { skip, agent, bot } = button.dataset
    const room = fights.room(id)
    if (skip !== undefined) {
      stage.skip?.()
      return seenAll()
    }
    if (bot !== undefined) {
      const next = await stopWaiting().catch(() => null)
      return next?.status === 'live' ? undefined : begin(null)
    }
    if (agent === undefined)
      return send(
        match.status === 'waiting'
          ? { button, url: roomLink(room), text: 'Fight me for the Big Cheese' }
          : { button, url: fightLink(id), text: SEND },
      )
    const text = await promptFor({ name: '', color: '', coaching: '', room }).catch(() => '')
    button.textContent = text && (await copyText(text)) ? 'Copied. Give it to an agent' : 'That did not work'
  })

  function invitation() {
    const room = fights.room(id)
    const html = room
      ? `<p><b>Send this link to your friend.</b> Lay your first cards while you wait.</p><output>${esc(roomLink(room))}</output><span class="go2">${sendButtons('go')}<button data-agent>Invite an agent</button></span>`
      : `<p><b>You are in the ring.</b> The next one who looks for a fight meets you. Lay your first cards while you wait.</p><span class="go2"><button data-bot>Fight the bot instead</button></span>`
    fill(strip, html)
  }

  /** Nobody came in five minutes. An open page still means that somebody waits. */
  async function reopen() {
    const room = fights.room(id)
    const tries = reopened.read()
    if (match.reason !== 'nobody came' || room === null || tries >= REOPEN) return false
    reopened.write(tries + 1)
    if (await isOutdated()) {
      location.reload() // the new version opens it, with rules that others can join
      return true
    }
    const next = await player.start({ ...fighter(), room, turn: turnTime.online() })
    const draft = mine.read(`draft:${id}`)
    if (draft) mine.write(`draft:${next}`, draft)
    fights.add(next, room)
    location.replace(`/m/${next}`)
    return true
  }

  stage.onPhase(phase => {
    // The arena waits when it has shown every round there is, and ends when the match is over.
    if (phase === 'wait' || phase === 'end') seenAll()
  })

  shared.watch(id, async next => {
    match = next
    if (match.status === 'live') reopened.write(0)
    // Who comes back to a running match wants their cards, not the rounds they have seen.
    shown ??= match.rounds.length
    if (match.status === 'done' && !match.b && (await reopen().catch(() => false))) return
    arrange()
  })
}
