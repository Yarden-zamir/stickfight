import { ARROW, exits } from '../../board.js'
import { KIND, icon, makeRules, title } from '../../rules.js'
import { POSES, poseAngles } from '../fighters/poses.js'
import { skeleton } from '../fighters/skeleton.js'
import { rules } from '../../../engine/index.js'
import { esc } from '../lib/dom.js'
import { otherSide } from '../lib/ring.js'

/** Rules that a match from before was fought with. */
async function oldRules(version) {
  const answer = await fetch(`/rules/${version}.json`)
  if (!answer.ok) throw new Error(`rules ${version}: ${answer.status}`)
  return answer.json()
}

export function createCards({ fighters }) {
  const drawn = {}

  /** The art on a card is the fighter's own strike pose, drawn by the same skeleton. */
  function art(move) {
    if (drawn[move]) return drawn[move]
    const n = { fly: 'rise' }[move] || move
    const j = skeleton(poseAngles(POSES[n] ? n : 'idle'))
    const P = k => `${(j[k].x * 24).toFixed(1)},${(-j[k].y * 24).toFixed(1)}`
    const L = (...k) => `<polyline points="${k.map(P).join(' ')}"/>`
    const [hx, hy] = P('head').split(',').map(Number)
    const mark =
      {
        cheese_throw: '<path d="M44-52l16-7v12zM58-36l12-5v9z"/>',
        fondue: '<path d="M38-58L90-72v36L38-46z"/>',
        block: '<path d="M34-88q22 40 0 80" class="o"/>',
        parry: '<path d="M36-84q20 36 0 70M46-78q16 30 0 58" class="o"/>',
        fly: '<path d="M-26 4v-26M0 10v-20M26 4v-26" class="o"/>',
        dash: '<path d="M-80-50h40M-86-34h40M-78-18h34" class="o"/>',
        sidestep: '<path d="M-38 4q38 18 76 0m-10-8l10 8-12 7" class="o"/>',
        charge: '<path d="M-44 0q-16-50 10-98 0 30 34 -8 34 38 34 8 26 48 10 98" class="o"/>',
        dodge: '<path d="M-58-70l12 12M-64-40h16M-58-10l12-12" class="o"/>',
        nibble: '<path d="M22-68l20-9v15z"/>',
        uppercut: '<path d="M34-20q14-50 0-88" class="o"/>',
        kick: '<path d="M10-24q50 0 58-46" class="o"/>',
        sweep: '<path d="M-20 6q50 10 80-6" class="o"/>',
      }[move] || ''
    const spikes = `<path class="h" d="M${hx - 9} ${hy - 2}l-7-13 8 5 0-14 7 11 7-13 1 15 9-6-6 15z"/>`
    return (drawn[move] =
      `<svg viewBox="-62 -112 124 122" aria-hidden="true"><g class="m">${mark}</g><g class="s">${L('hip', 'mid', 'neck')}${L('sh2', 'e2', 'h2')}${L('hp2', 'k2', 'f2')}${L('sh1', 'e1', 'h1')}${L('hp1', 'k1', 'f1')}</g>${spikes}<circle cx="${hx}" cy="${hy}" r="9"/></svg>`)
  }

  const rulebook = makeRules({
    rules: rules(),
    before: oldRules,
    art,
    names: s => [fighters[s].name, fighters[otherSide(s)].name],
  })

  const oldCondition = (w, saw) => (/^after /.test(w) ? `<span>${esc(w)}</span>` : rulebook.cond(w, saw))

  const cardHead = c =>
    `<header><b>${c.name && c.at ? esc(c.name) : title(c.move)}</b>${rulebook.data?.moves[c.move]?.cost != null ? `<i>${icon('stamina')}${rulebook.data.moves[c.move].cost}</i>` : ''}</header>`

  const oldCard = (c, i, cls = '') =>
    `<div class="cd k-${KIND[c.move] || 'move'} ${cls}" data-i="${i}" data-t="card">${cardHead(c)}${art(c.move)}<div class="if">${c.when?.length ? c.when.map(w => oldCondition(w)).join('') : '<span class="any">always</span>'}</div>${c.then ? `<div class="ch y">✓ ${title(c.then)}</div>` : ''}${c.else ? `<div class="ch n">✗ ${title(c.else)}</div>` : ''}<footer>${c.name ? esc(c.name) : ''}<u>R${c.round}</u></footer></div>`

  // A gate shows its conditions in order; a move shows where the spark leaves. Matches from before the boards keep their old cards.
  // take: the way the spark went. Conditions above it were false, the ones below were never looked at.
  const gateBranches = (c, take, saw) =>
    exits(c)
      .map(
        ([w, go]) =>
          `<div class="br w${w} ${String(take) === String(w) ? 'take' : ''}" data-b="${w}"><u>${w === 'else' ? 'E' : w + 1}</u>${w === 'else' ? '<span class="cond">else</span>' : rulebook.cond(c.if[w].test, take === 'else' || w <= take ? saw : null)}<s>${ARROW[go]}</s></div>`,
      )
      .join('')

  const card = (c, i, cls = '', take, saw) =>
    c.if
      ? `<div class="cd gate ${cls}" data-i="${i}" data-t="card" ${/show|dealt/.test(cls) ? '' : 'tabindex="0"'}><header><b>${icon('gate')}${c.name ? esc(c.name) : '<span class="gn">Gate</span>'}</b><i>${c.at}</i></header><div class="brs">${gateBranches(c, take, saw)}</div></div>`
      : !c.at
        ? oldCard(c, i, cls)
        : `<div class="cd k-${KIND[c.move] || 'move'} ${cls}" data-i="${i}" data-t="card" ${/show|dealt/.test(cls) ? '' : 'tabindex="0"'}>${cardHead(c)}${art(c.move)}${rulebook.stats(c.move)}<footer>${c.miss ? `<span class="ok">✓${ARROW[c.out]}</span><span class="ko">✗${ARROW[c.miss]}</span>` : `<span>then ${ARROW[c.out]}</span>`}<u>R${c.round}</u></footer></div>`

  return { rulebook, oldCondition, art, card }
}
