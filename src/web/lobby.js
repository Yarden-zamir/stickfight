// The front door: who you are, whom you fight, and what others are fighting.
import { HOUSE, isPractice } from '../game/practice.js'
import { cleanColor, isName } from '../game/protocol.js'
import { copyText, promptFor } from './prompt.js'
import { menu } from './menu.js'
import { askForSecond } from './play/dialogs.js'
import { esc, icon } from './rulebook/index.js'
import {
  COLORS,
  begin,
  beginCouch,
  fighter,
  fights,
  mine,
  newRoom,
  practice,
  saveFighter,
  secondFighter,
  source,
  turnTime,
} from './session.js'

const $ = id => document.getElementById(id)
const SHOWN = 12

export function openLobby() {
  const invited = new URLSearchParams(location.search).get('room')?.trim().slice(0, 32) || null
  you()
  agent()
  ways(invited)
  $('demo').onclick = event => watchDemo(event.currentTarget)
  follow(invited)
}

/* ---------- your fighter ---------- */

function you() {
  const name = $('pn')
  name.value = fighter().name
  name.oninput = () => {
    if (isName(name.value.trim())) saveFighter({ name: name.value.trim() })
    say(nameProblem())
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
    button.onclick = async () => {
      const problem = nameProblem()
      if (problem) {
        say(problem)
        return $('pn').focus()
      }
      say('')
      for (const each of buttons) each.disabled = true
      try {
        await go()
      } catch (error) {
        console.error(error)
        say(`That did not work: ${error.message}`)
      } finally {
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
  if (!invited) return
  // An invitation has one answer, so it comes first and everything else steps back.
  document.body.classList.add('invited')
  $('fighth').textContent = 'You are invited to a fight'
  $('fightp').hidden = false
  $('fightp').textContent = 'If your friend is not there yet, you wait for them.'
  $('friend').innerHTML = '<b>Join your friend</b><span>Six rounds, about ten minutes</span>'
  $('friend').classList.add('go')
  $('bot').classList.remove('go')
  $('friend').parentElement.prepend($('friend'))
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
  try {
    const text = await promptFor({
      name,
      color,
      coaching: $('pc').value,
      room: $('room')
        .value.replace(/[^\w -]/g, '')
        .trim(),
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

async function readArchive() {
  const answer = await fetch('/matches/index.json')
  if (!answer.ok) throw Error(`the archive answered ${answer.status}`)
  return answer.json()
}

function follow(invited) {
  let all = false
  let older = [] // pages that were asked for
  let end = false // nothing older is left in the ledger
  const draw = async () => {
    archive ??= readArchive().catch(() => {
      archive = undefined
      return { matches: [], champions: [], demos: [], failed: true }
    })
    const [old, recent, own] = await Promise.all([
      archive,
      source.recent().catch(() => null),
      practice.games().catch(() => []),
    ])
    resume(recent || [])
    if (!invited) strangers(recent)
    const known = new Set(old.matches.map(match => match.match))
    const online = new Map([...(recent || []), ...older].map(match => [match.match, match]))
    const fresh = [...online.values()].filter(
      match =>
        !known.has(match.match) &&
        (match.status !== 'waiting' || !match.private) &&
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
    const more = list.length > SHOWN && !all ? `Show all ${list.length}` : online.size && !end ? 'Older fights' : ''
    $('fights').innerHTML =
      list
        .slice(0, all ? list.length : SHOWN)
        .map(fightRow)
        .join('') + (more && `<button id="more">${more}</button>`) ||
      `<p>${recent || !old.failed ? 'No fights yet. Yours can be the first.' : 'The fights did not load. This page tries again by itself.'}</p>`
    if ($('more'))
      $('more').onclick = async event => {
        event.currentTarget.disabled = true
        if (all || list.length <= SHOWN) {
          const page = await source
            .older(Math.min(...[...online.values()].map(match => match.created)))
            .catch(() => null)
          if (page) older = [...older, ...page]
          end = page?.length === 0
        }
        all = true
        draw()
      }
    $('champions').innerHTML = old.champions.length
      ? table(old.champions.slice(0, SHOWN))
      : '<p>Nobody has won a Big Cheese yet.</p>'
  }
  draw()
  setInterval(() => document.hidden || draw(), 10_000)
  document.addEventListener('visibilitychange', () => document.hidden || draw())
}

/** Colors come from strangers too, so only a real one gets into a style. */
const dot = color => `<span class="dot" style="background:${/^#[0-9a-f]{6}$/i.test(color) ? color : '#fff'}"></span>`

function fightRow(match) {
  const { a, b, status, here } = match
  const state = status === 'live' ? `round ${Number(match.round)}` : status === 'waiting' ? 'waiting' : ''
  return `<a class="row0" href="/m/${encodeURIComponent(match.match)}"><b>${dot(a.color)}<bdi>${esc(a.name)}</bdi></b><span class="tag">${Number(a.cheese) || 0} : ${Number(b?.cheese) || 0}</span><b>${b ? `<bdi>${esc(b.name)}</bdi>` + dot(b.color) : 'nobody yet'}</b>${state || here ? `<span class="tag ${status}">${[state, here && 'only on this device'].filter(Boolean).join(', ')}</span>` : ''}</a>`
}

const table = champions =>
  `<table><tr><th>Fighter</th><th>Big Cheeses</th><th>Fights</th><th>Wedges</th></tr>${champions
    .map(
      row =>
        `<tr><td>${dot(row.color)}<b><bdi>${esc(row.name)}</bdi></b></td><td>${Number(row.big_cheeses)}</td><td>${Number(row.fights)}</td><td>${Number(row.wedges)}</td></tr>`,
    )
    .join('')}</table>`

function strangers(recent) {
  const own = new Set(fights.list().map(fight => fight.id))
  const waiting = recent?.findLast(match => match.status === 'waiting' && !match.private && !own.has(match.match))
  $('stranger').querySelector('b').textContent = waiting ? 'Join the one who waits' : 'Fight a stranger'
  $('strangers').textContent = waiting
    ? `${waiting.a.name} is in the ring and needs a rival`
    : recent
      ? 'Nobody waits right now. You wait up to five minutes'
      : 'The ring does not answer. The bot always does'
}

/** A closed tab is no reason to lose a fight. */
async function resume(recent) {
  for (const { id } of fights.list()) {
    const match = isPractice(id) ? await practice.sync(id).catch(() => null) : recent.find(each => each.match === id)
    if (!match || match.status === 'done') continue
    const link = $('resume')
    link.href = `/m/${encodeURIComponent(id)}`
    link.textContent =
      match.status === 'waiting'
        ? 'You still wait for a rival. Go back to the ring'
        : `Your fight is still on: round ${match.round}. Go back`
    link.hidden = false
    return
  }
  $('resume').hidden = true
}

/** Demos are real fights between designed boards. Everyone gets the ones they have not seen first. */
async function watchDemo(button) {
  button.disabled = true
  const { demos } = await archive
  const ids = demos.map(match => match.match)
  const seen = (mine.read('demos') || []).filter(id => ids.includes(id))
  const fresh = ids.filter(id => !seen.includes(id))
  const from = fresh.length ? fresh : ids.filter(id => id !== seen.at(-1) || ids.length === 1)
  if (!from.length) {
    button.textContent = 'No demo right now'
    return
  }
  const id = from[Math.floor(Math.random() * from.length)]
  mine.write('demos', [...(fresh.length ? seen : seen.slice(-1)), id])
  button.disabled = false
  location.href = `/m/${encodeURIComponent(id)}`
}
