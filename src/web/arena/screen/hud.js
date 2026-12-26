import { BEATS, OVERTIME, ROUNDS, isOvertime } from '../../../engine/index.js'
import { icon } from '../../rulebook/index.js'
import { $, message, put, write } from '../lib/dom.js'
import { SIDES } from '../lib/ring.js'
import { SCENES } from '../stage/scenes.js'

/** How long a caption can be read at least, in seconds of the fight's clock. */
const READING = 0.9

export function createHud({ show, stageEl, track, log, talk, pops, fighters, cards, picture, signs, labels, old }) {
  const { drawTrack } = track
  const { drawLog } = log
  const { placeSqueaks, topSqueak } = talk
  const { placePops } = pops
  const { card } = cards
  const { renderer } = picture

  let captionHeight = 0

  /** Everything that lies over the picture, once per frame. */
  function drawHud() {
    const { fighting } = show
    const inRound = show.phase === 'intro' || fighting || show.phase === 'outro'
    $('nx').classList.toggle('go', show.held)
    $('hud').hidden = !inRound
    $('msg').classList.toggle('low', show.phase === 'end' || show.phase === 'outro')
    $('msg').classList.toggle('top', show.phase === 'intro' && show.t < 2.7)
    $('ca').hidden = $('cb').hidden = !fighting && !(show.phase === 'outro' && stageEl.clientWidth > 700)
    stageEl.classList.toggle('result', show.phase === 'outro')
    put('cap', fighting ? caption() : '')
    if ($('cap').offsetHeight !== captionHeight) {
      captionHeight = $('cap').offsetHeight
      stageEl.style.setProperty('--cap', captionHeight + 'px') // on a phone the cards stand on it
    }
    $('track').hidden = !inRound
    if (inRound) {
      drawTrack()
      drawLog()
      if (show.phase === 'intro') introHud()
      for (const side of SIDES) sideHud(side, fighting)
      labels.nameMoves()
      roundHud(fighting)
      if (show.phase === 'outro') outroHud()
    } else {
      stageEl.classList.remove('film', 'hot')
      waitingHud()
    }
    placeSqueaks()
    const roof = ($('hud').hidden ? 10 : $('hud').offsetHeight + 4) + topSqueak()
    $('count').style.top = topSqueak() ? `max(20%, ${roof}px)` : '' // the bubble of a phone stands where it counts
    if (show.phase !== 'intro') put('deal', '')
    if (!inRound)
      for (const side of SIDES) {
        $('u' + side).hidden = true
        $('m' + side).textContent = ''
      }
    placePops(roof, labels.obstacles)
  }

  /** What the last beat brought. While the next one is on its way it says which beat it tells about, and then it goes. */
  function caption() {
    const { lines, beat, at } = show.caption
    const past = beat !== show.beatIndex
    if (past && show.phase === 'beat' && show.clock - at > READING) return ''
    return lines.map((line, i) => `<p>${past && !i ? `<u>Beat ${beat + 1}</u> ` : ''}${line}</p>`).join('')
  }

  /** Health, power, crowd and wedges of one fighter, and what they say. */
  function sideHud(side, fighting) {
    const fighter = fighters[side]
    const w = $('w' + side)
    $('hp' + side).style.width = fighter.hp + '%'
    $('hq' + side).style.width = fighter.hp + '%'
    write($('v' + side), fighter.hp)
    if (show.match.old) old.drawStamina(side)
    put('pw' + side, chips(side, fighting))
    $('pw' + side).classList.toggle('max', fighter.brokeLimit || fighter.power >= 7)
    const won =
      show.phase === 'outro'
        ? show.round.cheese
        : show.roundIndex
          ? show.match.rounds[show.roundIndex - 1].cheese
          : { a: 0, b: 0 }
    const n = String(won[side])
    if (w.dataset.n !== n) {
      w.dataset.n = n
      w.textContent = n < 1 ? '' : n <= 6 ? '🧀'.repeat(n) : `🧀×${n}`
      w.setAttribute('aria-label', `${n} wedges`)
    }
    labels.fitName(side)
    labels.sayTaunt(side)
  }

  /** The small signs under a health bar: power, meltdown and the mood of the crowd. */
  function chips(side, fighting) {
    const fighter = fighters[side]
    const mood = fighting && fighter.mood
    const word = sign => {
      const text = signs.word(sign)
      return text && ` <small>${text}</small>`
    }
    let h = show.match.old ? old.staminaChip(side) : ''
    if (show.hasPower) h += `<span data-t="f:my_power">${icon('power')}${fighter.power + 1}k${word('power')}</span>`
    if (fighting && show.heat() > 1)
      h += `<span class="mt" data-t="${isOvertime(show.beatIndex + 1) ? 'overtime' : 'meltdown'}">${icon('meltdown')}×${show.heat()}${word('heat')}</span>`
    if (mood?.level) {
      const dots = Array.from({ length: mood.limit || 0 }, (_, i) => `<i class="${i < mood.n ? 'on' : ''}"></i>`).join(
        '',
      )
      h += `<span class="md l${mood.level}" data-t="crowd" data-x="${side}" aria-label="crowd: ${mood.n} passive beats">${icon(['', 'bored', 'cross', 'mad'][mood.level])}${dots}${word('crowd')}</span>`
    }
    return h
  }

  function roundHud(fighting) {
    const round = show.round
    const beat = show.beatIndex + 1
    write($('rn'), 'ROUND ' + round.round)
    stageEl.classList.toggle('hot', show.heat() > 1)
    stageEl.classList.toggle('film', show.lastBlow && show.phase === 'beat' && show.t > show.score.last - 0.01)
    write(
      $('bt'),
      !fighting
        ? SCENES[show.roundIndex % 6].name
        : isOvertime(beat)
          ? `overtime ${beat - BEATS} / ${OVERTIME}`
          : `beat ${beat} / ${BEATS}`,
    )
    $('bt').dataset.t = !fighting ? 'round' : isOvertime(beat) ? 'overtime' : show.heat() > 1 ? 'meltdown' : 'beat'
    write($('pr'), `${round.prize} wedge${round.prize > 1 ? 's' : ''} at stake`)
  }

  /** Before the fight: each fighter in turn, with the cards they just laid. */
  function introHud() {
    const round = show.round
    const s = show.t < 1.35 ? 'a' : 'b'
    const dealt = round.decks[s].map((c, i) => (c.round === round.round ? card(c, i, 'dealt') : '')).join('')
    message(show.t < 2.7 ? fighters[s].name : 'FIGHT!')
    put('deal', show.t < 2.7 ? dealt || '<p>passes: no new cards</p>' : '')
    $('deal').dataset.s = s
  }

  function outroHud() {
    const round = show.round
    if (!round.ko && show.t < 1.5) return message('TIME!', `${round.hp[0]} HP against ${round.hp[1]} HP`)
    if (!round.winner)
      return message('Draw', show.round.round === ROUNDS ? 'Nobody gets the wedges' : 'Wedges carry over')
    const n = round.prize + round.bonus
    const how = round.beyond
      ? `Double K.O., hit ${Math.min(...round.beyond)} below zero against ${Math.max(...round.beyond)} · `
      : round.ko
        ? ''
        : `${Math.max(...round.hp)} to ${Math.min(...round.hp)} HP · `
    message(
      `${fighters[round.winner].name} ${show.preview ? 'would take' : 'takes'} the round`,
      `${how}+${n} cheese wedge${n > 1 ? 's' : ''}${round.bonus ? ' (K.O. bonus)' : ''}`,
    )
  }

  /** What to say while there is no fight to watch. */
  function waitingHud() {
    if (show.phase === 'missing') message('No such fight', 'This match does not exist.')
    else if (!show.match) {
      if (renderer) message('Loading', 'Warming up the fondue')
    } else if (show.phase !== 'wait') return
    else if (!show.match.b && show.match.status === 'done') message('Nobody came', 'This invitation is over.')
    else if (!show.match.b) message('Waiting for a rival', `${show.match.a.name} is warming up`)
    else
      message(
        `Round ${show.match.round}: decks are cooking`,
        SIDES.map(side => `${show.match[side].name}: ${show.match[side].ready ? 'locked in' : 'choosing cards'}`).join(
          ' · ',
        ),
      )
  }

  return { drawHud }
}
