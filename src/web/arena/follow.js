import { ROUNDS, VERSION } from '../../engine/index.js'
import { icon } from '../rulebook/index.js'
import { $ } from './lib/dom.js'
import { adapt } from './old/adapt.js'
import { learnOldMoves } from './old/moves.js'
import { numbersOf, rulesOf } from './old/rules.js'
import { SIDES } from './lib/ring.js'

const RETRY = 1500

/** Follows the match: who fights, which rounds there are, and what to show next. */
export function createFollow({
  id,
  source,
  me,
  show,
  fighters,
  bodies,
  cards,
  texts,
  track,
  rounds,
  seeking,
  choreography,
}) {
  const { rulebook } = cards
  const { paint, distinctColor } = bodies
  const { beginRound, beginFinale } = rounds
  let latest = null
  let shown = null // what show.match was made from
  let arrived = false

  function start() {
    source.watch(id, receive).catch(error => {
      if (error.code === 'missing') show.phase = 'missing'
      else console.error(error)
    })
  }

  async function receive(news) {
    latest = news
    if (show.preview) return // taken up again by resume()
    const match = adapt(news)
    let rules = []
    try {
      if (match.old) rules = await rulesOf(match)
      else if (match.rules < VERSION) rules = [await numbersOf(match)]
    } catch {
      setTimeout(() => latest === news && receive(news), RETRY)
      return
    }
    if (latest !== news || show.preview) return
    if (match.old) learnOldMoves({ choreography })
    rulebook.use(...rules)
    show.match = match
    shown = news
    $('stage').classList.toggle('nost', !match.old)
    introduce(match)
    drawTabs(match)
    if (show.phase !== 'wait') return
    if (!arrived && me && match.status === 'live' && match.rounds.length) seeking.standBy(match.rounds.length)
    else if (match.rounds.length > show.roundIndex) beginRound(show.roundIndex)
    else if (match.status === 'done' && match.b) beginFinale()
    arrived = true
  }

  /** Names and colors of both fighters, everywhere. */
  function introduce(match) {
    for (const side of SIDES) {
      if (!match[side]) continue
      fighters[side].name = match[side].name
      paint(side, side === 'b' ? distinctColor(match.a.color, match.b.color) : match.a.color)
      $('n' + side).textContent = match[side].name
      $('v2' + side).textContent = texts.shortName(side)
    }
    document.title = match.b ? `${match.a.name} vs ${match.b.name} | The Big Cheese` : 'The Big Cheese'
  }

  /** One button per round, and one for the finale. While the match runs: the rounds to come, and for spectators the way to now. */
  function drawTabs({ rounds: all, status, b }) {
    const key = all.length + status
    if ($('jump').dataset.k !== key) {
      const tab = (index, tip, name, text, more = '') =>
        `<button data-i="${index}" data-t="${tip}" aria-label="${name}" ${more}>${text}</button>`
      const live = status === 'live'
      const rounds = Array.from({ length: live ? ROUNDS : all.length }, (_, i) =>
        tab(i, 'round', `Round ${i + 1}`, i + 1, all[i] ? '' : 'disabled'),
      )
      $('jump').dataset.k = key
      $('jump').innerHTML =
        rounds.join('') +
        (live && !me ? tab('live', 'key:live', 'Live', '<i></i>Live', 'class="live"') : '') +
        (status === 'done' && b ? tab('end', 'crown', 'Finale', icon('crown')) : '')
    }
    track.markTabs()
  }

  /** After a preview: whatever happened in the match meanwhile. */
  function resume() {
    if (latest && latest !== shown) receive(latest)
  }

  return { start, resume, introduce }
}
