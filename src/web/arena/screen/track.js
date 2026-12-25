import { BEATS, OVERTIME, isMeltdown, isOvertime } from '../../../engine/index.js'
import { title } from '../../rulebook/index.js'
import { $, esc } from '../lib/dom.js'
import { SIDES, otherSide } from '../lib/ring.js'

export function createTrack({ show, fighters }) {
  /** Live means: the last round there is, or waiting for the next one. */
  function isOn(tab) {
    if (tab === 'live') return show.phase === 'wait' || show.roundIndex === show.match.rounds.length - 1
    if (show.phase === 'end') return tab === 'end'
    return show.phase !== 'wait' && +tab === show.roundIndex
  }

  const markTabs = () =>
    show.preview ||
    document.querySelectorAll('#jump button').forEach(b => {
      const q = show.match.rounds[+b.dataset.i]
      const known = q && show.finished[b.dataset.i]
      b.classList.toggle('wa', !!known && q.winner === 'a')
      b.classList.toggle('wb', !!known && q.winner === 'b')
      b.classList.toggle('ko', !!known && q.ko)
      b.classList.toggle('on', isOn(b.dataset.i))
    })

  function drawTrack() {
    const round = show.round
    const seen = show.watched[show.roundIndex] ?? -1
    const n = isOvertime(round.beats.length) && isOvertime(seen + 2) ? BEATS + OVERTIME : BEATS
    const key = [show.roundIndex, n, seen, show.beatIndex, show.phase === 'outro', show.phase === 'intro'].join()
    if ($('track').dataset.k === key) return
    $('track').dataset.k = key
    $('track').style.setProperty('--n', n)
    $('track').innerHTML = Array.from({ length: n }, (_, i) => {
      const b = round.beats[i]
      const known = b && i <= seen
      const hot = isMeltdown(i + 1) || isOvertime(i + 1)
      const bar = s =>
        known && b[s].dmg
          ? `<i class="${s}" style="height:${Math.min(46, 9 + b[s].dmg * 0.8)}%"></i>`
          : known && b[otherSide(s)].boo
            ? `<i class="${s} crowd" style="height:${Math.min(46, 9 + b[otherSide(s)].boo * 0.8)}%"></i>`
            : ''
      const ko = known && round.ko && i === round.beats.length - 1
      const tip = known
        ? `Beat ${i + 1}: ${SIDES.map(side => `${fighters[side].name} ${title(b[side].move)}${b[side].dmg ? ' −' + b[side].dmg : ''}${b[side].boo ? ' (booed −' + b[side].boo + ')' : ''}`).join(' · ')}`
        : `Beat ${i + 1}`
      return `<button data-b="${i}" class="${i === show.beatIndex && show.phase !== 'intro' && show.phase !== 'outro' ? 'now' : ''} ${known ? 'seen' : ''} ${hot ? 'melt' : ''} ${isOvertime(i + 1) ? 'extra' : ''}" ${seen >= round.beats.length - 1 && !b ? 'disabled' : ''} data-t="beat" aria-label="${esc(tip)}">${bar('a')}${bar('b')}${ko ? '<em>K.O.</em>' : ''}<u>${i + 1}</u></button>`
    }).join('')
  }

  return { markTabs, drawTrack }
}
