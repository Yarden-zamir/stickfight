import { isGate } from '../../../engine/index.js'
import { ARROW } from '../../board.js'
import { createRulebook, gateFace, kindClass, moveFace, title } from '../../rulebook/index.js'
import { art } from '../../rulebook/art.js'
import { esc } from '../lib/dom.js'
import { otherSide } from '../lib/ring.js'

export function createCards(parts) {
  const { fighters, show } = parts

  const rulebook = createRulebook({ names: side => [fighters[side].name, fighters[otherSide(side)].name] })

  const header = c => `<header><b>${c.name && c.at ? esc(c.name) : title(c.move)}</b>${rulebook.badge(c.move)}</header>`

  /** Big boards can be read with the keyboard. */
  const focus = cls => (/show|dealt/.test(cls) ? '' : 'tabindex="0"')

  /**
   * A gate shows its conditions in order. took: the way the spark went. Conditions above it were false, the ones below
   * were never looked at. A new one says them in words: nobody has seen it yet, and there is room.
   */
  function gateCard(c, i, cls, took, saw) {
    const words = cls === 'dealt' && !show.match.old
    const condition = way => {
      if (way === 'else') return `<span class="cond ${words ? 'words' : ''}">${words ? 'otherwise' : 'else'}</span>`
      const { test } = c.if[way]
      if (words) return `<span class="cond words">${esc(rulebook.sayCondition(test, ['me', 'the rival']))}</span>`
      return rulebook.drawCondition(test, took === 'else' || way <= took ? saw : null)
    }
    return `<div class="cd gate ${cls}" data-i="${i}" data-t="card" ${focus(cls)}>${gateFace(c, { condition, taken: took })}</div>`
  }

  /** A move shows its numbers and where the spark leaves. */
  function moveCard(c, i, cls) {
    const ways = c.miss
      ? `<span class="ok">✓${ARROW[c.out]}</span><span class="ko">✗${ARROW[c.miss]}</span>`
      : `<span>then ${ARROW[c.out]}</span>`
    return `<div class="cd ${kindClass(c)} ${cls}" data-i="${i}" data-t="card" ${focus(cls)}>${moveFace(c, { rulebook, foot: `${ways}<u>R${c.round}</u>` })}</div>`
  }

  /** The card with number i of a deck. took and saw: what the spark did on it. */
  function card(c, i, cls = '', took, saw) {
    if (isGate(c)) return gateCard(c, i, cls, took, saw)
    return c.at ? moveCard(c, i, cls) : parts.old.drawCard(c, i, cls, header(c))
  }

  return { rulebook, art, card }
}
