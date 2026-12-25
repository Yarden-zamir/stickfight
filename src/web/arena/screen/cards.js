import { exits, isGate } from '../../../engine/index.js'
import { ARROW } from '../../board.js'
import { KIND, icon, createRulebook, title } from '../../rulebook/index.js'
import { art } from '../../rulebook/art.js'
import { esc } from '../lib/dom.js'
import { otherSide } from '../lib/ring.js'

export function createCards(parts) {
  const { fighters, show } = parts

  const rulebook = createRulebook({ names: side => [fighters[side].name, fighters[otherSide(side)].name] })

  const header = c => `<header><b>${c.name && c.at ? esc(c.name) : title(c.move)}</b>${rulebook.badge(c.move)}</header>`

  /** Big boards can be read with the keyboard. */
  const focus = cls => (/show|dealt/.test(cls) ? '' : 'tabindex="0"')

  /** One row per way out. took: the way the spark went. Conditions above it were false, the ones below were never looked at. */
  function branch(c, [way, side], took, saw, words) {
    const looked = took === 'else' || way <= took
    const condition = words
      ? `<span class="cond words">${way === 'else' ? 'otherwise' : esc(rulebook.sayCondition(c.if[way].test, ['me', 'the rival']))}</span>`
      : way === 'else'
        ? '<span class="cond">else</span>'
        : rulebook.drawCondition(c.if[way].test, looked ? saw : null)
    return `<div class="br w${way} ${String(took) === String(way) ? 'take' : ''}" data-b="${way}"><u>${way === 'else' ? 'E' : way + 1}</u>${condition}<s>${ARROW[side]}</s></div>`
  }

  /** A gate shows its conditions in order. A new one says them in words: nobody has seen it yet, and there is room, because a round brings one gate at most. */
  const gateCard = (c, i, cls, took, saw) =>
    `<div class="cd gate ${cls}" data-i="${i}" data-t="card" ${focus(cls)}><header><b>${icon('gate')}${c.name ? esc(c.name) : '<span class="gn">Gate</span>'}</b><i>${c.at}</i></header><div class="brs">${exits(
      c,
    )
      .map(exit => branch(c, exit, took, saw, cls === 'dealt' && !show.match.old))
      .join('')}</div></div>`

  /** A move shows its numbers and where the spark leaves. */
  function moveCard(c, i, cls) {
    const ways = c.miss
      ? `<span class="ok">✓${ARROW[c.out]}</span><span class="ko">✗${ARROW[c.miss]}</span>`
      : `<span>then ${ARROW[c.out]}</span>`
    return `<div class="cd k-${KIND[c.move]} ${cls}" data-i="${i}" data-t="card" ${focus(cls)}>${header(c)}${art(c.move)}${rulebook.stats(c.move)}<footer>${ways}<u>R${c.round}</u></footer></div>`
  }

  /** The card with number i of a deck. took and saw: what the spark did on it. */
  function card(c, i, cls = '', took, saw) {
    if (isGate(c)) return gateCard(c, i, cls, took, saw)
    return c.at ? moveCard(c, i, cls) : parts.old.drawCard(c, i, cls, header(c))
  }

  return { rulebook, art, card }
}
