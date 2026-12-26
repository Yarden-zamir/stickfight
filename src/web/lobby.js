// The front door: who you are, whom you fight, and what others are fighting.
import { VERSION } from '../engine/index.js'
import { HOUSE, isPractice } from '../game/practice.js'
import { createFightList, findRunning } from './fight-list.js'
import { cleanColor, isName } from '../game/protocol.js'
import { copyText, promptFor, roomName } from './prompt.js'
import { menu } from './menu.js'
import { askForSecond } from './play/dialogs.js'
import { esc, icon } from './rulebook/index.js'
import {
  COLORS,
  begin,
  beginCouch,
  fighter,
  fights,
  isOutdated,
  mine,
  newRoom,
  practice,
  saveFighter,
  secondFighter,
  source,
  turnTime,
  wasUpdated,
} from './session.js'

const $ = id => document.getElementById(id)
const SHOWN = 12
const LONG = 10 * 60_000 // a tab that was away this long may have missed a release

export function openLobby() {
  const invited = roomName(new URLSearchParams(location.search).get('room')) || null
  you()
  agent()
  ways(invited)
  $('demo').disabled = false
  $('demo').onclick = event => watchDemo(event.currentTarget)
  follow(invited)
  if (wasUpdated()) say('This page was out of date and is new now. Start your fight again.')
  keepFresh()
  warmUp()
}

/** The arena is most of what a fight loads. It arrives while the visitor still reads, once the lobby is complete. */
function warmUp() {
  if (navigator.connection?.saveData) return
  const load = () => import('./match.js').catch(() => {}) // the page of the fight tries again and says so
  const calm = () => (window.requestIdleCallback ?? (run => setTimeout(run, 500)))(load)
  if (document.readyState === 'complete') calm()
  else addEventListener('load', calm, { once: true })
}

/** Who comes back to an old tab gets the new page, unless they are in the middle of something. */
function keepFresh() {
  let left = Date.now()
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return (left = Date.now())
    if (Date.now() - left < LONG || !(await isOutdated())) return
    if (!document.querySelector('dialog[open]') && !document.activeElement?.matches('input, textarea'))
      location.reload()
  })
}

/* ---------- your fighter ---------- */

function you() {
  const name = $('pn')
  name.value = fighter().name
  name.oninput = () => {
    if (isName(name.value.trim())) saveFighter({ name: name.value.trim() })
    $('noname').textContent = nameProblem()
    preview()
  }
  const own = Object.assign(document.createElement('input'), { type: 'color', id: 'own' })
  own.setAttribute('aria-label', 'Any other color')
  own.oninput = () => paint(own.value)
  $('sw').innerHTML = COLORS.map(
    ([title, hex]) => `<button type="button" data-c="${hex}" aria-label="${title}" style="--h:${hex}"></button>`,
  ).join('')
  $('sw').append(own)
  $('sw').onclick = event => {
    const button = event.target.closest('button')
    if (button) paint(button.dataset.c)
  }
  function paint(color) {
    saveFighter({ color })
    for (const button of $('sw').querySelectorAll('button'))
      button.setAttribute('aria-pressed', button.dataset.c === color)
    own.value = color
    own.classList.toggle('on', !COLORS.some(([, hex]) => hex === color))
    $('me').style.setProperty('--h', cleanColor(color))
    preview()
  }
  paint(fighter().color)
}

const nameProblem = () =>
  isName($('pn').value.trim())
    ? ''
    : 'A name has 2 to 24 letters or digits. Spaces, dots and dashes may stand between them.'
const say = text => {
  $('oops').textContent = text
}

/* ---------- fight yourself ---------- */

/** Applies to every fight that starts here. A friend or a stranger who joins gets the same. */
function turns() {
  const options = turnTime.choices.map(minutes => ({
    value: String(minutes),
    name: minutes ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : 'No limit',
    about: minutes ? '' : 'Online 15 minutes',
  }))
  $('turn').innerHTML = menu({ label: 'Time per round', options, now: String(turnTime.read()) })
  $('turn').onchange = event => turnTime.save(Number(event.target.value))
}

function ways(invited) {
  turns()
  const buttons = [$('bot'), $('couch'), $('stranger'), $('friend')]
  const start = (button, go) => {
    button.disabled = false
    button.onclick = async () => {
      const problem = nameProblem()
      if (problem) {
        $('noname').textContent = problem
        return $('pn').focus()
      }
      say('')
      for (const each of buttons) each.disabled = true
      button.setAttribute('aria-busy', 'true')
      try {
        await go()
      } catch (error) {
        console.error(error)
        say(
          error.status || !/fetch|network|load failed|timed? ?out/i.test(error.message)
            ? `That did not work: ${error.message}`
            : 'No connection. Try again in a moment.',
        )
        $('oops').scrollIntoView({ block: 'nearest' })
      } finally {
        button.removeAttribute('aria-busy')
        for (const each of buttons) each.disabled = false
      }
    }
  }
  start($('bot'), () => begin(null))
  start($('couch'), async () => {
    const rival = await askForSecond(secondFighter(), COLORS, fighter())
    if (rival) await beginCouch(rival)
  })
  start($('stranger'), () => begin(''))
  start($('friend'), () => begin(invited || newRoom()))
}

/* ---------- send an agent ---------- */

function agent() {
  const saved = mine.read('coaching')
  if (saved) $('pc').value = saved
  $('pc').oninput = () => {
    mine.write('coaching', $('pc').value)
    preview()
  }
  $('room').oninput = preview
  $('copy').onclick = async () => {
    const copied = await copyText($('prompt').textContent)
    $('copy').textContent = copied ? 'Copied. Give it to your agent' : 'Copy it from the box below'
    if (!copied) $('prompt').closest('details').open = true
  }
  preview()
}

let turn = 0
async function preview() {
  const mineNow = ++turn
  $('left').textContent = `${280 - $('pc').value.length} left`
  $('copy').innerHTML = `${icon('copy')}Copy my prompt`
  const { name, color } = fighter()
  if ($('room').value.trim() && !roomName($('room').value)) {
    // Without this the agent would go to the public queue and never meet the friend's.
    $('copy').disabled = true
    $('copy').textContent = 'The room name needs a letter or a digit'
    return
  }
  try {
    const text = await promptFor({
      name,
      color,
      coaching: $('pc').value,
      room: $('room').value,
    })
    if (mineNow === turn) $('prompt').textContent = text
    $('copy').disabled = false
  } catch {
    $('copy').disabled = true
    $('copy').textContent = 'The prompt did not load. Reload the page'
  }
}

/* ---------- fights and champions ---------- */

let archive

/** The finished fights that the site serves. After a failure the next call asks again. */
const readArchive = () =>
  (archive ??= fetch('/matches/index.json')
    .then(answer => {
      if (!answer.ok) throw Error(`the archive answered ${answer.status}`)
      return answer.json()
    })
    .catch(() => {
      archive = undefined
      return { matches: [], champions: [], demos: [], failed: true }
    }))

/** Changes the page only when there is news, so that the focus of a keyboard and the place of a reader stay. */
function put(id, html) {
  if ($(id).dataset.html === html) return
  $(id).dataset.html = html
  $(id).innerHTML = html
}

function follow() {
  let all = false
  const online = createFightList(source)
  const draw = async () => {
    const [old, recent, own] = await Promise.all([readArchive(), online.refresh(), practice.games().catch(() => [])])
    resume(recent)
    strangers(recent)
    const known = new Set(old.matches.map(match => match.match))
    const fresh = online.all.filter(
      match =>
        !known.has(match.match) &&
        match.status !== 'waiting' && // the button for strangers says who waits
        match.reason !== 'nobody came' &&
        match.reason !== 'cancelled',
    )
    // Games against the house or between two people at one device are only here. Nobody else has them.
    const here = own
      .filter(match => match.rounds.length || match.status === 'live')
      .map(match => ({ ...match, here: true }))
    const list = [...here, ...fresh, ...old.matches.filter(match => match.b?.name !== HOUSE)].sort(
      (x, y) => y.created - x.created,
    )
    const more = list.length > SHOWN && !all ? `Show all ${list.length}` : recent && !online.end ? 'Older fights' : ''
    put(
      'fights',
      list
        .slice(0, all ? list.length : SHOWN)
        .map(fightRow)
        .join('') + (more && `<button id="more">${more}</button>`) ||
        `<p>${recent || !old.failed ? 'No fights yet.' : 'The fights did not load. This page tries again by itself.'}</p>`,
    )
    if ($('more'))
      $('more').onclick = async event => {
        const button = event.currentTarget
        button.disabled = true
        if (all || list.length <= SHOWN) await online.older()
        all = true
        await draw()
        button.disabled = false // it is still the same one when nothing new came
      }
    put(
      'champions',
      old.champions.length
        ? table(old.champions.slice(0, SHOWN))
        : `<p>${old.failed ? 'The champions did not load.' : 'Nobody has won a Big Cheese yet.'}</p>`,
    )
  }
  draw()
  setInterval(() => document.hidden || draw(), 10_000)
  document.addEventListener('visibilitychange', () => document.hidden || draw())
  addEventListener('pageshow', event => event.persisted && draw()) // the way back from a fight
}

/** Colors come from strangers too, so only a real one gets into a style. */
const safe = color => (/^#[0-9a-f]{6}$/i.test(color) ? color : '#fff')
const dot = color => `<span class="dot" style="background:${safe(color)}"></span>`
const crown = color =>
  `<span class="won" style="color:${safe(color)}">${icon('crown')}<span class="unseen">Winner</span></span>`

function fightRow(match) {
  const { a, b, status, here } = match
  const state = status === 'live' ? `live, round ${Number(match.round)}` : ''
  const mark = seat => (match.winner === seat ? crown : dot)(match[seat].color)
  return `<a class="row0" href="/m/${encodeURIComponent(match.match)}"><b class="who">${mark('a')}<bdi>${esc(a.name)}</bdi></b><span class="tag">${Number(a.cheese) || 0} : ${Number(b?.cheese) || 0}</span><b class="who">${b ? `<bdi>${esc(b.name)}</bdi>` + mark('b') : 'nobody'}</b>${state || here ? `<span class="tag ${status}">${[state, here && 'only on this device'].filter(Boolean).join(', ')}</span>` : ''}</a>`
}

const table = champions =>
  `<table><tr><th>Fighter</th><th>Big Cheeses</th><th>Fights</th><th>Wedges</th></tr>${champions
    .map(
      row =>
        `<tr><td><b class="who">${dot(row.color)}<bdi>${esc(row.name)}</bdi></b></td><td>${Number(row.big_cheeses)}</td><td>${Number(row.fights)}</td><td>${Number(row.wedges)}</td></tr>`,
    )
    .join('')}</table>`

function strangers(recent) {
  const own = new Set(fights.list().map(fight => fight.id))
  const waiting = recent?.findLast(
    match => match.status === 'waiting' && !match.private && match.rules === VERSION && !own.has(match.match),
  )
  $('stranger').querySelector('b').textContent = waiting ? 'Join the one who waits' : 'Fight a stranger'
  $('strangers').textContent = waiting
    ? `${waiting.a.name} is in the ring and needs a rival`
    : recent
      ? 'Nobody waits right now'
      : 'No connection'
}

/** A closed tab is no reason to lose a fight. */
async function resume(recent) {
  const own = fights.list().filter(fight => !fight.over)
  const match = await findRunning({
    own: own.map(fight => fight.id),
    recent,
    practice,
    source,
    onOver: id => fights.finish(id),
  })
  if (match === undefined) return // no answer is no news about it
  const link = $('resume')
  link.hidden = !match
  if (!match) return
  link.href = `/m/${encodeURIComponent(match.match)}`
  link.textContent =
    match.status === 'waiting'
      ? 'You still wait for a rival. Go back to the ring'
      : `Your fight is still on: round ${match.round}. Go back`
}

/** Demos are real fights between designed boards. Everyone gets the ones they have not seen first. */
async function watchDemo(button) {
  button.disabled = true
  const { demos, failed } = await readArchive()
  const ids = demos.map(match => match.match)
  const seen = (mine.read('demos') || []).filter(id => ids.includes(id))
  const fresh = ids.filter(id => !seen.includes(id))
  const from = fresh.length ? fresh : ids.filter(id => id !== seen.at(-1) || ids.length === 1)
  if (!from.length) {
    button.textContent = failed ? 'The demo did not load. Try again' : 'No demo right now'
    button.disabled = !failed
    return
  }
  const id = from[Math.floor(Math.random() * from.length)]
  mine.write('demos', [...(fresh.length ? seen : seen.slice(-1)), id])
  button.disabled = false
  location.href = `/m/${encodeURIComponent(id)}`
}
