import { BEATS, isMeltdown } from '../../../engine/index.js'
import { KIND, icon } from '../../rulebook/index.js'
import { $, esc } from '../lib/dom.js'
import { POWER_UPS, SIDES, otherSide } from '../lib/ring.js'

/** Beats before the meltdown. */
const calmBeats = Array.from({ length: BEATS }, (_, i) => i + 1).filter(beat => !isMeltdown(beat)).length

export function createLog({ texts, cards, boards, fighters, show }) {
  const { damageTag, whyMissed, booTag, moveName, shortName } = texts
  const { rulebook, art } = cards
  const { whyNoMove } = boards

  /** One fighter's side of a beat in the log: the move, what came of it, and everything that mattered. */
  function logEntry(round, index, side) {
    const beat = round.beats[index]
    const before = round.beats[index - 1]
    const foe = otherSide(side)
    const event = beat[side]
    const reply = beat[foe]
    const tag = (k, t, c = '') => `<span class="tg ${c}" data-t="${k}">${t}</span>`
    const d = damageTag(index, side, event.dmg)
    const what =
      event.move === 'stunned'
        ? 'loses the beat'
        : {
            hit: 'hits' + d,
            blocked: 'is blocked' + d,
            parried: 'is countered',
            parry: 'strikes back' + d,
            dodged: 'is dodged',
            stuffed: 'is beaten to it',
            whiff: 'misses: ' + whyMissed(beat, before, side),
            slipped: 'slips away',
            healed: `<em class="g">+${event.hp - (before?.[side].hp ?? 100)} health</em>`,
            interrupted: 'is interrupted',
          }[event.result] ||
          {
            block: reply.result === 'blocked' ? 'holds' : 'nothing to block',
            parry: 'nothing to counter',
            dodge: 'steps back',
            dash: 'closes in',
            fly: 'takes off',
            sidestep: 'changes lane',
          }[event.move] ||
          (POWER_UPS.has(event.move) ? `+${rulebook.rules.power.charge} power` : '')
    const tags = [
      event.move === 'scrap' && event.path && tag('start', whyNoMove(side, event)),
      event.flank && tag('flank', 'flank', 'up'),
      event.dive && tag('dive', 'dive', 'up'),
      reply.splat && tag('wall', 'into the wall', 'up'),
      event.bonus && tag(event.bonus.about, event.bonus.tag, 'up'),
      event.limit && tag('limit', 'limit break', 'up'),
      event.stunned && tag('stunned', 'down next beat', 'dn'),
      event.boo && `<span class="tg dn"><span data-t="crowd">crowd</span>${booTag(index, side, event.boo)}</span>`,
      round.ko && index === round.beats.length - 1 && event.hp <= 0 && tag('ko', 'K.O.', 'dn'),
    ].filter(Boolean)
    return `<div class="en ${side}" data-s="${side}"><span class="mvi k-${KIND[event.move] || 'move'}" data-t="${event.move === 'stunned' ? 'stunned' : 'move:' + event.move}">${art(event.move === 'stunned' ? 'kneel' : event.move)}</span><div><b>${moveName(event.move)}</b> <span class="wh">${what}</span>${tags.length ? `<div class="tgs">${tags.join('')}</div>` : ''}</div><span class="lh" data-t="f:my_hp">${icon('hp')}${event.hp}</span></div>`
  }

  /** Two labels at nearly the same height move apart, and stay between top and bottom. */
  function keepApart(p, q, top, bottom) {
    const near = 17 - Math.abs(p.y - q.y)
    if (near <= 0) return
    const [upper, lower] = p.y <= q.y ? [p, q] : [q, p]
    upper.y -= near / 2
    lower.y += near / 2
    if (upper.y < top) {
      lower.y += top - upper.y
      upper.y = top
    }
    if (lower.y > bottom) {
      upper.y -= lower.y - bottom
      lower.y = bottom
    }
  }

  /** Health of both fighters after every beat you have watched. Solid is the left fighter, dashed the right one, so color is never needed to tell them apart. */
  function healthGraph(round, beats, current, width, height, mini) {
    const n = Math.max(BEATS, beats.length)
    const L = mini ? 2 : 34
    const R = mini ? 2 : Math.min(150, width * 0.27)
    const T = mini ? 3 : 14
    const B = mini ? 3 : 24
    const x = i => L + ((width - L - R) * i) / n
    const y = v => T + (height - T - B) * (1 - v / 100)
    const hp = s => [100, ...beats.map(b => b[s].hp)]
    const line2 = s =>
      hp(s)
        .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
        .join('')
    const lines = SIDES.map(side => `<path class="ln ${side}" d="${line2(side)}"/>`).join('')
    if (mini)
      return `<svg width="${width}" height="${height}" aria-hidden="true"><path class="ax" d="M${L} ${height - 1.5}H${width - R}"/>${lines}</svg>`
    const ends = SIDES.map(side => ({ s: side, v: hp(side).at(-1), y: y(hp(side).at(-1)) }))
    keepApart(...ends, T + 2, height - B)
    const hits = SIDES.flatMap(side =>
      beats.map((b, i) => {
        const lost = hp(side)[i] - b[side].hp
        return lost > 0
          ? `<circle class="pt ${side}" cx="${x(i + 1)}" cy="${y(b[side].hp)}" r="${lost >= 18 ? 6 : 4}"/>`
          : ''
      }),
    ).join('')
    return `<svg width="${width}" height="${height}" role="img" aria-label="Health after each beat. ${SIDES.map(side => `${esc(fighters[side].name)}: ${hp(side).join(', ')}`).join('. ')}">
      <rect class="hotz" x="${x(calmBeats)}" y="${T}" width="${x(n) - x(calmBeats)}" height="${height - T - B}"/><text class="zl" x="${x(calmBeats) + 5}" y="${T + 12}">Meltdown</text>${[0, 50, 100].map(v => `<path class="${v ? 'gr' : 'ax'}" d="M${L} ${y(v)}H${x(n)}"/><text class="tk" x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}${Array.from(
        { length: n },
        (_, i) => i + 1,
      )
        .filter(i => i === 1 || i % 4 === 0)
        .map(i => `<text class="tk" x="${x(i)}" y="${height - 7}" text-anchor="middle">${i}</text>`)
        .join('')}
      ${current >= 0 && current < beats.length ? `<path class="cur" d="M${x(current + 1)} ${T}V${height - B}"/>` : ''}${lines}${hits}${ends.map(e => `<path class="key ${e.s}" d="M${x(beats.length) + 9} ${e.y}h16"/><text class="nl" x="${x(beats.length) + 30}" y="${e.y + 4.5}"><tspan class="vl">${e.v}</tspan> ${esc(shortName(e.s).slice(0, 13))}</text>`).join('')}
      ${beats.map((_, i) => `<rect class="hitb" data-t="beat" data-b="${i}" x="${x(i + 0.5)}" y="0" width="${x(1) - x(0)}" height="${height}"/>`).join('')}</svg>`
  }

  /** The fight log: every beat you have watched, the newest on top. */
  function drawLog() {
    if (show.preview) return
    const round = show.round
    const seen = show.watched[show.roundIndex] ?? -1
    const box = $('log')
    const open = box.classList.contains('open')
    const k = [
      show.roundIndex,
      seen,
      show.beatIndex,
      show.phase === 'intro',
      show.phase === 'outro',
      open,
      box.clientWidth,
      fighters.a.color,
    ].join()
    if (box.dataset.k === k) return
    box.dataset.k = k
    const list = box.querySelector('.rows')
    const was = list.scrollHeight
    const top = list.scrollTop
    const at = round.beats.slice(0, seen + 1)
    const cur = show.phase === 'intro' ? -1 : show.beatIndex
    box.querySelector('.spark2').innerHTML = healthGraph(round, at, cur, 128, 30, true)
    if (open)
      box.querySelector('.graph').innerHTML = healthGraph(
        round,
        at,
        cur,
        Math.max(280, box.querySelector('.graph').clientWidth),
        190,
      )
    box.querySelector('.tot').innerHTML = SIDES.map(side => {
      const best = at.reduce((m, b) => (b[side].dmg > (m?.[side].dmg || 0) ? b : m), null)
      return `<span data-s="${side}"><i class="dot2 ${side}"></i> ${esc(shortName(side))}: <b>${at.reduce((n, b) => n + b[side].dmg, 0)}</b> damage${best ? `, best ${moveName(best[side].move)}${damageTag(at.indexOf(best), side, best[side].dmg)}` : ''}</span>`
    }).join('')
    list.innerHTML =
      at
        .map(
          (b, n) =>
            `<div class="lg ${n === show.beatIndex && show.phase !== 'outro' && show.phase !== 'intro' ? 'now' : ''} ${b.heat ? 'hot' : ''}">${logEntry(round, n, 'a')}<button data-b="${n}" data-t="beat" aria-label="Go to beat ${n + 1}">${n + 1}</button>${logEntry(round, n, 'b')}</div>`,
        )
        .reverse()
        .join('') || '<p class="none">Every blow shows up here as it lands.</p>'
    if (top > 4) list.scrollTop = top + list.scrollHeight - was
  }

  return { drawLog }
}
