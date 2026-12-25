import { icon } from '../rules.js'
import { $ } from './lib/dom.js'
import { SIDES } from './lib/ring.js'

const RETRY = 1500

/** Follows the match: who fights, which rounds there are, and what to show next. */
export function createFollow({ id, source, me, show, fighters, bodies, cards, texts, track, rounds, seeking }) {
  const { rulebook } = cards
  const { paint, distinctColor } = bodies
  const { beginRound, beginFinale } = rounds
  let latest = null
  let arrived = false

  function start() {
    source.watch(id, receive).catch(error => {
      if (error.code === 'missing' || error.message === '404') show.phase = 'missing'
      else console.error(error)
    })
  }

  async function receive(match) {
    latest = match
    if (show.preview) return // taken up again by resume()
    const legacy = (match.rules ?? 1) < 3 && match.rounds.length > 0 && !match.rounds.some(hasMoods)
    try {
      await rulebook.use(match.start, legacy, match.rules)
    } catch {
      setTimeout(() => latest === match && receive(match), RETRY)
      return
    }
    if (latest !== match || show.preview) return
    show.match = match
    show.legacy = legacy
    $('stage').classList.toggle('nost', !!rulebook.data.version)
    introduce(match)
    drawTabs(match)
    if (show.phase !== 'wait') return
    if (!arrived && me && match.status === 'live' && match.rounds.length) seeking.standBy(match.rounds.length)
    else if (match.rounds.length > show.roundIndex) beginRound(show.roundIndex)
    else if (match.status === 'done' && match.b) beginFinale()
    arrived = true
  }

  const hasMoods = round => round.beats.some(beat => beat.a.stall || beat.b.stall)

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

  /** One button per round, and one for the finale. */
  function drawTabs({ rounds: all, status, b }) {
    const key = all.length + status
    if ($('jump').dataset.k !== key) {
      const tab = (index, tip, name, text) =>
        `<button data-i="${index}" data-t="${tip}" aria-label="${name}">${text}</button>`
      $('jump').dataset.k = key
      $('jump').innerHTML =
        all.map((_, i) => tab(i, 'round', `Round ${i + 1}`, i + 1)).join('') +
        (status === 'done' && b ? tab('end', 'crown', 'Finale', icon('crown')) : '')
    }
    track.markTabs()
  }

  /** After a preview: whatever happened in the match meanwhile. */
  function resume() {
    if (latest && latest !== show.match) receive(latest)
  }

  return { start, resume, introduce }
}
