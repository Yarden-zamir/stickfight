// One match on screen: the arena, and for a player the deck builder below it. One watcher feeds both.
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
  ledger,
  mine,
  player,
  playerOf,
  roomLink,
  source,
  turnTime,
} from './session.js'

const $ = id => document.getElementById(id)
const REOPEN = 6 // how often an invitation opens again by itself while its page stays open

/** Nobody has ever fought under this address. */
function noSuchFight() {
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
      running ??= source.watch(id, push, { onError })
      return running
    },
    read: async () => last ?? source.read(id),
  }
}

export async function openMatch(id) {
  const shared = shareWatch(id)
  const seats = playerOf(id)
  let me = await seats.seat(id).catch(() => null)
  const stage = arena(id, { source: shared, me })
  shared.watch(id, () => {}).catch(error => error.code === 'missing' && noSuchFight())
  if (!me) return
  document.body.classList.add('seated')

  const el = $('play')
  const strip = document.createElement('div')
  strip.className = 'strip'
  strip.hidden = true
  el.before(strip)

  let match = null
  let shown = null // how many rounds the player has watched or skipped
  let colorsTold = false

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
  function tellColors() {
    if (colorsTold || !match.b || match.rounds.length || match.status !== 'live') return
    colorsTold = true
    setTimeout(() => {
      const worn = $('arena').style.getPropertyValue('--b').trim()
      if (!worn || worn.toLowerCase() === match.b.color.toLowerCase()) return
      builder.tell(
        `You both picked a similar color, so ${me === 'b' ? 'you wear' : 'your rival wears'} another one in this fight.`,
      )
    }, 700)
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

  /** Either a round plays and the arena is large, or the player builds and the board is. */
  function arrange() {
    if (!match) return
    const unseen = match.rounds.length > shown
    const mode = unseen ? 'watch' : 'build'
    if (document.body.dataset.mode !== mode) scrollTo({ top: 0 }) // the fight and the board both start at the top
    document.body.dataset.mode = mode
    el.hidden = unseen
    strip.hidden = !unseen && match.status !== 'waiting'
    if (unseen) {
      const round = match.rounds.length
      const over = match.status === 'done'
      strip.innerHTML = `<p>${over ? 'The last round.' : `Round ${round} is on.`}</p><button class="go" data-skip>${over ? 'Show the result' : match.couch ? 'Skip to the cards' : 'Skip to my cards'}</button>`
    } else {
      if (match.status === 'waiting') invitation()
      if (match.couch && match.status === 'live') passTo(turnOf(match))
      builder.update(match)
      tellColors()
    }
  }

  function seenAll() {
    if (!match || shown >= match.rounds.length) return
    shown = match.rounds.length
    arrange()
  }

  strip.addEventListener('click', async event => {
    const button = event.target.closest('button')
    if (!button) return
    const { skip, link, share, agent, bot } = button.dataset
    const room = fights.room(id)
    if (skip !== undefined) {
      stage.skip?.()
      return seenAll()
    }
    if (bot !== undefined) {
      const next = await stopWaiting().catch(() => null)
      return next?.status === 'live' ? undefined : begin(null)
    }
    if (share !== undefined)
      return navigator
        .share({ title: 'The Big Cheese', text: 'Fight me for the Big Cheese', url: roomLink(room) })
        .catch(() => {})
    if (link !== undefined)
      button.textContent = (await copyText(roomLink(room))) ? 'Copied. Send it' : 'Copy the link above'
    if (agent !== undefined) {
      const text = await promptFor({ name: '', color: '', coaching: '', room }).catch(() => '')
      button.textContent = text && (await copyText(text)) ? 'Copied. Give it to an agent' : 'That did not work'
    }
  })

  function invitation() {
    const room = fights.room(id)
    const html = room
      ? `<p><b>Send this link to your friend.</b> Lay your first cards while you wait.</p><output>${esc(roomLink(room))}</output><span class="go2"><button class="go" data-link>Copy the link</button>${navigator.share ? '<button data-share>Share</button>' : ''}<button data-agent>Invite an agent</button></span>`
      : `<p><b>You are in the ring.</b> The next one who looks for a fight meets you. Lay your first cards while you wait.</p><span class="go2"><button data-bot>Fight the bot instead</button></span>`
    if (strip.dataset.html === html) return
    strip.dataset.html = html
    strip.innerHTML = html
  }

  /** Nobody came in five minutes. An open page still means that somebody waits. */
  async function reopen() {
    const room = fights.room(id)
    const tries = Number(sessionStorage.getItem('reopened') || 0)
    if (match.reason !== 'nobody came' || room === null || tries >= REOPEN) return false
    sessionStorage.setItem('reopened', tries + 1)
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
    if (match.status === 'live') sessionStorage.removeItem('reopened')
    // Who comes back to a running match wants their cards, not the rounds they have seen.
    shown ??= match.rounds.length
    if (match.status === 'done' && !match.b && (await reopen().catch(() => false))) return
    arrange()
  })
}
