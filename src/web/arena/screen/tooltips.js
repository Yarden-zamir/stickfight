import { exits, isGate, isMeltdown, isOvertime } from '../../../engine/index.js'
import { ARROW } from '../../board.js'
import { icon, tagOf, tips, title } from '../../rulebook/index.js'
import { $, esc } from '../lib/dom.js'
import { SIDES, otherSide } from '../lib/ring.js'

export function createTooltips({ show, cards, fighters, texts, old }) {
  let explainLaid = () => null // the deck builder knows about its own cards
  const { rulebook } = cards
  const { damageTag } = texts

  /** A card on a board: what it does, where its ways lead, and how it did in this round. */
  function explainCard(side, index) {
    const deck = show.round?.decks[side]
    const c = deck?.[index]
    if (!c) return null
    const at = show.boards?.[side]?.[0]
    const done = show.watched[show.roundIndex] ?? -1
    const B = show.round.beats.slice(0, done + 1).map(b => b[side])
    const link = rulebook.link
    const to = way => {
      const j = at?.next(index, way)
      return j == null
        ? 'to <button class="tl" data-t="start">START</button>'
        : `<b>${deck[j].at}</b> ${isGate(deck[j]) ? '<button class="tl" data-t="gate">Gate</button>' : `<button class="tl" data-t="move:${deck[j].move}">${title(deck[j].move)}</button>`}`
    }
    const dir = go => `<s>${ARROW[go]}</s>`
    const foot = `<p class="why">${c.at ? `Cell ${c.at} · ` : ''}added in round ${c.round}${at && c.at && at.topOf(c.at) !== index ? ' · covered by a newer card' : ''}</p>`
    if (isGate(c)) {
      const by = {}
      B.forEach(e => e.path?.forEach(q => q.card === index && (by[q.exit] = (by[q.exit] || 0) + 1)))
      return {
        icon: 'gate',
        title: c.name || 'Gate',
        html: `<p>${link('The first condition that is true decides where the spark goes. A gate costs no beat.', 'gate')}</p><ol class="ways">${exits(
          c,
        )
          .map(
            ([w, go]) =>
              `<li class="w${w}"><u>${tagOf(c, w)}</u><div>${w === 'else' ? 'Otherwise' : rulebook.drawCondition(c.if[w].test) + `<span class="say2">If ${esc(rulebook.sayCondition(c.if[w].test, [fighters[side].name, fighters[otherSide(side)].name]))}</span>`}<span class="to">${dir(go)} ${to(w)}${by[w] ? ` <em>taken ${by[w]}×</em>` : ''}</span></div></li>`,
          )
          .join('')}</ol>${foot}`,
      }
    }
    const m = rulebook.moveCard(c.move)
    const on = B.filter(e => e.card === index)
    const dmg = on.reduce((a, e) => a + (e.dmg || 0), 0)
    if (!c.at) return old.explainCard(c, m, foot)
    return {
      ...m,
      title: c.name ? `${c.name} (${m.title})` : m.title,
      html: `${m.html}<ol class="ways">${c.miss ? `<li class="w0"><u>✓</u><div>It worked<span class="to">${dir(c.out)} ${to('out')}</span></div></li><li class="welse"><u>✗</u><div>It did not<span class="to">${dir(c.miss)} ${to('miss')}</span></div></li>` : `<li class="wout"><u>→</u><div>Then<span class="to">${dir(c.out)} ${to('out')}</span></div></li>`}</ol>${on.length ? `<p><b>This round so far:</b> played ${on.length}×, worked ${on.filter(e => e.worked).length}×${dmg ? `, ${dmg} damage` : ''}.</p>` : ''}${foot}`,
    }
  }

  const BUTTONS = {
    prev: ['prev', 'Previous beat', 'Left arrow'],
    play: ['play', 'Play or pause', 'Space, or click the fight'],
    next: ['next', 'Next beat', 'Right arrow'],
    turns: ['turns', 'Turn by turn', 'Stops after every beat until you ask for the next one. T'],
    speed: ['speed', 'Speed', 'Up and down arrows'],
    live: ['play', 'Live', 'This match is being fought right now. Goes to the latest round.'],
    sound: ['sound', 'Sound on or off', 'M'],
    volume: ['sound', 'Volume', ''],
    music: ['music', 'Music on or off', 'Effects stay on'],
    full: ['full', 'Full screen', 'F'],
  }

  const EXPLAIN = {
    laid: data => explainLaid(data),
    dmg: data => explainDamage(data),
    crowd: (data, side) => fighters[data.x]?.mood?.level && explainMood(fighters[data.x], side),
    beat: data => data.b != null && explainBeat(+data.b),
    pile: (data, side) => explainPile(data.x, side),
  }

  /** The hover card for a data-t key: about this match where there is something to say, otherwise the rule. */
  function explain(key, data, side) {
    if (key.startsWith('key:')) {
      const [symbol, name, how] = BUTTONS[key.slice(4)]
      return { icon: symbol, title: name, html: how ? `<p>${how}</p>` : '' }
    }
    if (key === 'card') return explainCard(side, +data.i)
    const about = EXPLAIN[key]?.(data, side)
    if (about) return about
    const rule = rulebook.explain(key, data, side)
    const now = valueNow(key, side, otherSide(side))
    if (!rule || now === undefined || show.phase === 'end') return rule
    return { ...rule, html: `<p class="now2">Now <b>${now}</b></p>` + rule.html }
  }

  const valueNow = (key, me, rival) =>
    ({
      'f:my_hp': fighters[me].hp,
      'f:opp_hp': fighters[rival].hp,
      'f:my_power': fighters[me].power + 1 + 'k',
      'f:opp_power': fighters[rival].power + 1 + 'k',
      ...(show.match.old && old.staminaNow(me, rival)),
    })[key]

  function explainMood({ name, mood }, side) {
    const rule = rulebook.explain('crowd', {}, side)
    const { level, n, limit } = mood
    const next = level === 3 ? 'The next one gets cheese.' : `It forgives ${limit}.`
    return {
      ...rule,
      icon: ['', 'bored', 'cross', 'mad'][level],
      title: ['', 'The crowd grumbles', 'The crowd is annoyed', 'Cheese at the ready'][level],
      html: `<p><b>${esc(name)}</b> has let ${n} beat${n > 1 ? 's' : ''} pass without a real attack. ${next}</p>${rule.html}`,
    }
  }

  function explainBeat(index) {
    const beat = index <= (show.watched[show.roundIndex] ?? -1) && show.round.beats[index]
    const row = side => {
      const { move, result, dmg, boo } = beat[side]
      const hit = dmg ? `<span class="to">${icon('damage')}${damageTag(index, side, dmg)} damage</span>` : ''
      const pelted = boo ? `<span class="to">${icon('crowd')} ${rulebook.link(`${boo} from the crowd`, '')}</span>` : ''
      return `<li><i class="dot2 ${side}"></i><div><b>${esc(fighters[side].name)}</b> <button class="tl" data-t="move:${move}">${title(move)}</button>${result ? ` · ${result}` : ''}${hit}${pelted}</div></li>`
    }
    const what = beat
      ? `<ol class="ways">${SIDES.map(row).join('')}</ol>`
      : '<p>Not watched yet. Click to jump here.</p>'
    const part = isOvertime(index + 1) ? 'Part of overtime.' : isMeltdown(index + 1) ? 'Part of the meltdown.' : ''
    const heat = part && `<p>${rulebook.link(part, '')}</p>`
    return { icon: 'beat', title: `Beat ${index + 1}`, html: what + heat }
  }

  function explainPile(cell, side) {
    const rule = rulebook.explain('pile', {}, side)
    const under = show.round.decks[side].filter(card => card.at === cell).slice(0, -1)
    const names = under.map(({ if: gate, move }) =>
      gate ? 'a gate' : `<button class="tl" data-t="move:${move}">${title(move)}</button>`,
    )
    return { ...rule, html: rule.html + `<p>Under this one: ${names.join(', ')}.</p>` }
  }

  const hints = tips($('arena'), explain)

  const row = (symbol, key, text, value) =>
    `<li><span class="tl2" data-t="${key}">${icon(symbol)}</span><div>${text}</div><b>${value}</b></li>`
  const word = (key, text) => `<button class="tl" data-t="${key}">${text}</button>`

  function heatRow(index, factor) {
    const key = isOvertime(index + 1) ? 'overtime' : 'meltdown'
    return row('meltdown', key, word(key, rulebook.nameOf(key)), '×' + factor)
  }

  /** The damage of one blow, step by step, as the engine worked it out. */
  function explainDamage(data) {
    const index = +data.b
    const side = data.x
    const beat = show.round.beats[index]
    if (data.k === 'boo') return explainCheese(index, side)
    const event = beat[side]
    const { calc, move } = event
    const name = word('move:' + move, title(move))
    const head = { icon: 'damage', title: `−${event.dmg} for ${fighters[otherSide(side)].name}` }
    if (!calc) return { ...head, html: old.noCalculation(name, esc(fighters[side].name)) }
    const { by } = calc
    const level = (show.round.beats[index - 1]?.[side].power ?? show.roundIndex) + 1
    const times = factor => '×' + +factor.toFixed(2)
    const steps = [
      row('damage', 'damage', name + (move === 'parry' ? ' strikes back' : ', base damage'), calc.base),
      by.power && row('power', 'power', `${word('power', 'Power')} ${level}k`, times(by.power)),
      ...(show.match.old ? old.factors(by) : []).map(([symbol, key, text, before = '', after = '', factor]) =>
        row(symbol, key, before + word(key, text) + after, times(factor)),
      ),
      by.wear && row('wear', 'wear', `${word('wear', rulebook.nameOf('wear'))}: used again too soon`, times(by.wear)),
      by.late &&
        row(
          'speed',
          'late',
          `${word('late', rulebook.nameOf('late'))}: ${title(beat[otherSide(side)].move)} was faster`,
          times(by.late),
        ),
      by.heat && heatRow(index, +by.heat.toFixed(2)),
    ].filter(Boolean)
    const total = `<li class="tot"><span></span><div>Total</div><b>${event.dmg}</b></li>`
    return { ...head, html: `<ol class="sum">${steps.join('')}${total}</ol>` }
  }

  /** What the crowd threw. Cheese grows with the meltdown too. */
  function explainCheese(index, side) {
    const beat = show.round.beats[index]
    const { boo } = beat[side]
    const heat = beat.heat || 1
    const cheese = row('crowd', 'crowd', `${word('crowd', 'Cheese')} for stalling`, Math.round(boo / heat))
    return {
      icon: 'crowd',
      title: `−${boo} from the crowd`,
      html: `<ol class="sum">${cheese}${heat > 1 ? heatRow(index, heat) : ''}</ol><p class="why">${esc(fighters[side].name)} did not reach the rival for too many beats in a row.</p>`,
    }
  }

  return { hints, explainLaidWith: explain => (explainLaid = explain) }
}
