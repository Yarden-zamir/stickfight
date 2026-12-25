import { NAMES, icon } from '../../rules.js'
import { $, message, put } from '../lib/dom.js'
import { V3, clamp } from '../lib/math.js'
import { SIDES } from '../lib/ring.js'
import { SCENES } from '../stage/scenes.js'

export function createHud({ show, stageEl, track, log, talk, pops, fighters, cards, picture, stage }) {
  const { drawTrack } = track
  const { drawLog } = log
  const { placeSqueaks, topSqueak } = talk
  const { placePops } = pops
  const { card } = cards
  const { renderer } = picture
  const { camera } = stage

  // Scratch values, so that a frame allocates little
  const screenPoint = V3()

  /** Everything that lies over the picture, once per frame. */
  function drawHud() {
    const { fighting } = show
    const inRound = show.phase === 'intro' || fighting || show.phase === 'outro'
    $('nx').classList.toggle('go', show.held)
    $('hud').hidden = !inRound
    $('msg').classList.toggle('low', show.phase === 'end' || show.phase === 'outro')
    $('msg').classList.toggle('top', show.phase === 'intro' && show.t < 2.7)
    $('ca').hidden = $('cb').hidden = !fighting && !(show.phase === 'outro' && stageEl.clientWidth > 700)
    put('cap', fighting ? show.caption.map(x => `<p>${x}</p>`).join('') : '')
    $('track').hidden = !inRound
    if (inRound) {
      drawTrack()
      drawLog()
      for (const side of SIDES) sideHud(side, fighting)
      partNames()
      roundHud(fighting)
      if (show.phase === 'intro') introHud()
      else if (show.phase === 'outro') outroHud()
    } else waitingHud()
    placeSqueaks()
    if (show.phase !== 'intro') put('deal', '')
    if (!inRound)
      for (const side of SIDES) {
        $('u' + side).hidden = true
        $('m' + side).textContent = ''
      }
    placePops(($('hud').hidden ? 10 : $('hud').offsetHeight + 4) + topSqueak())
  }

  /** Health, power, crowd and wedges of one fighter, and the two labels that follow the body. */
  function sideHud(side, fighting) {
    const fighter = fighters[side]
    const w = $('w' + side)
    const l = $('m' + side)
    const u = $('u' + side)
    $('hp' + side).style.width = fighter.hp + '%'
    $('hq' + side).style.width = fighter.hp + '%'
    $('v' + side).textContent = fighter.hp
    $('ki' + side).style.setProperty('--n', fighter.stamina * 10 + '%')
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
    const name = show.phase === 'beat' && fighter.event ? (NAMES[fighter.event.move] ?? '') : ''
    if (l.textContent !== name) l.textContent = name
    if (name) placeLabel(l, V3(fighter.pos.x, fighter.pos.y - 0.35, fighter.pos.z + 0.5), -50)
    const b = show.taunts.find(q => q.s === side)
    const on = show.phase === 'intro' && b && (side === 'a' ? show.t < 1.35 : show.t >= 1.35 && show.t < 2.7)
    u.hidden = !on
    if (!on) return
    if (u.textContent !== b.text) u.textContent = b.text
    placeLabel(u, V3(fighter.pos.x + fighter.face * 1.6, 3.5, 0), -50)
  }

  /** The small signs under a health bar: stamina, power, meltdown and the mood of the crowd. */
  function chips(side, fighting) {
    const fighter = fighters[side]
    const mood = fighting && fighter.mood
    let h = ''
    if (fighter.hasPower && fighter.stamina != null)
      h += `<span data-t="f:my_stamina">${icon('stamina')}${fighter.stamina}</span>`
    if (fighter.hasPower) h += `<span data-t="f:my_power">${icon('power')}${fighter.power + 1}k</span>`
    if (fighting && show.heat() > 1)
      h += `<span class="mt" data-t="${show.beatIndex > 15 ? 'overtime' : 'meltdown'}">${icon('meltdown')}×${show.heat()}</span>`
    if (mood?.level) {
      const dots = Array.from({ length: mood.limit || 0 }, (_, i) => `<i class="${i < mood.n ? 'on' : ''}"></i>`).join(
        '',
      )
      h += `<span class="md l${mood.level}" data-t="crowd" data-x="${side}" aria-label="crowd: ${mood.n} passive beats">${icon(['', 'bored', 'cross', 'mad'][mood.level])}${dots}</span>`
    }
    return h
  }

  /** Keeps the two move names apart when the fighters stand close. */
  function partNames() {
    const la = $('ma')
    const lb = $('mb')
    if (!la.textContent || !lb.textContent) return
    const p = la.getBoundingClientRect()
    const q = lb.getBoundingClientRect()
    const left = p.left <= q.left
    const over = (left ? p.right - q.left : q.right - p.left) + 10
    if (over <= 0 || Math.abs(p.top - q.top) >= p.height) return
    la.style.transform = `translateX(${(left ? -over : over) / 2}px) ` + la.style.transform
    lb.style.transform = `translateX(${(left ? over : -over) / 2}px) ` + lb.style.transform
  }

  function roundHud(fighting) {
    const round = show.round
    const over = show.beatIndex > 15
    $('rn').textContent = 'ROUND ' + round.round
    stageEl.classList.toggle('hot', show.heat() > 1)
    stageEl.classList.toggle('film', show.lastBlow && show.phase === 'beat' && show.t > show.score.last - 0.01)
    $('bt').textContent = !fighting
      ? SCENES[show.roundIndex % 6].name
      : over
        ? `overtime ${show.beatIndex - 15} / 4`
        : `beat ${show.beatIndex + 1} / 16`
    $('bt').dataset.t = !fighting ? 'round' : over ? 'overtime' : show.heat() > 1 ? 'meltdown' : 'beat'
    $('pr').textContent = `${round.prize} wedge${round.prize > 1 ? 's' : ''} at stake`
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
    if (!round.winner) return message('Draw', show.roundIndex === 5 ? 'Nobody gets the wedges' : 'Wedges carry over')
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

  function placeLabel(el, point, shift) {
    screenPoint.copy(point).project(camera)
    const w = stageEl.clientWidth
    const h = stageEl.clientHeight
    const half = el.offsetWidth / 2 + 4
    el.style.transform = `translate(${clamp((screenPoint.x * 0.5 + 0.5) * w, half, Math.max(half, w - half))}px,${clamp((-screenPoint.y * 0.5 + 0.5) * h, h * 0.2, h - 34 - ($('cap').offsetHeight || 0))}px) translate(${shift}%,-50%)`
  }

  return { drawHud }
}
