import { ARROW, exits } from '../../board.js'
import { icon, tips, title } from '../../rules.js'
import { $, esc } from '../lib/dom.js'
import { SIDES, otherSide } from '../lib/ring.js'

export function createTooltips({ show, cards, fighters, texts }) {
  const { rulebook, oldCondition } = cards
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
        : `<b>${deck[j].at}</b> ${deck[j].if ? '<button class="tl" data-t="gate">Gate</button>' : `<button class="tl" data-t="move:${deck[j].move}">${title(deck[j].move)}</button>`}`
    }
    const dir = go => `<s>${ARROW[go]}</s>`
    const foot = `<p class="why">${c.at ? `Cell ${c.at} · ` : ''}added in round ${c.round}${at && c.at && at.topOf(c.at) !== index ? ' · covered by a newer card' : ''}</p>`
    if (c.if) {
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
              `<li class="w${w}"><u>${w === 'else' ? 'E' : w + 1}</u><div>${w === 'else' ? 'Otherwise' : rulebook.cond(c.if[w].test) + `<span class="say2">If ${esc(rulebook.sentence(c.if[w].test, [fighters[side].name, fighters[otherSide(side)].name]))}</span>`}<span class="to">${dir(go)} ${to(w)}${by[w] ? ` <em>taken ${by[w]}×</em>` : ''}</span></div></li>`,
          )
          .join('')}</ol>${foot}`,
      }
    }
    const m = rulebook.moveCard(c.move)
    const on = B.filter(e => e.card === index)
    const dmg = on.reduce((a, e) => a + (e.dmg || 0), 0)
    if (!c.at)
      return {
        ...m,
        html:
          m.html + (c.when?.length ? `<div class="big">${c.when.map(w => oldCondition(w)).join('')}</div>` : '') + foot,
      }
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
    sound: ['sound', 'Sound on or off', 'M'],
    volume: ['sound', 'Volume', ''],
    music: ['music', 'Music on or off', 'Effects stay on'],
    full: ['full', 'Full screen', 'F'],
  }

  const EXPLAIN = {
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
    const now = valueNow(key, fighters[side], fighters[otherSide(side)])
    if (!rule || now === undefined || show.phase === 'end') return rule
    return { ...rule, html: `<p class="now2">Now <b>${now}</b></p>` + rule.html }
  }

  const valueNow = (key, me, rival) =>
    ({
      'f:my_hp': me.hp,
      'f:opp_hp': rival.hp,
      'f:my_stamina': me.stamina,
      'f:opp_stamina': rival.stamina,
      'f:my_power': me.power + 1 + 'k',
      'f:opp_power': rival.power + 1 + 'k',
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
    const part = index > 15 ? 'Part of overtime.' : index > 11 ? 'Part of the meltdown.' : ''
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

  /** The damage of one blow, step by step, as the engine worked it out. */
  function explainDamage(data) {
    const n = +data.b
    const s = data.x
    const round = show.round
    const beat = round.beats[n]
    const event = beat[s]
    const o = otherSide(s)
    const row = (ic, k, text, v) =>
      `<li><span class="tl2" data-t="${k}">${icon(ic)}</span><div>${text}</div><b>${v}</b></li>`
    const tl = (k, t) => `<button class="tl" data-t="${k}">${t}</button>`
    if (data.k === 'boo') {
      const h = beat.heat || 1
      return {
        icon: 'crowd',
        title: `−${event.boo} from the crowd`,
        html: `<ol class="sum">${row('crowd', 'crowd', `${tl('crowd', 'Cheese')} for stalling`, h > 1 ? Math.round(event.boo / h) : event.boo)}${h > 1 ? row('meltdown', 'meltdown', tl('meltdown', n > 15 ? 'Overtime' : 'Meltdown'), '×' + h) : ''}</ol><p class="why">${esc(fighters[s].name)} did not reach the rival for too many beats in a row.</p>`,
      }
    }
    const c = event.calc
    const back = event.move === 'parry'
    const name = tl('move:' + event.move, title(event.move))
    const head = { icon: 'damage', title: `−${event.dmg} for ${fighters[o].name}` }
    if (!c)
      return {
        ...head,
        html: `<p>${name} by ${esc(fighters[s].name)}. This match is older than the damage breakdown, so only the total was kept.</p>`,
      }
    const lvl = (round.beats[n - 1]?.[s].power ?? show.roundIndex) + 1
    const x = c.by
    const v = k => '×' + +x[k].toFixed(2)
    const foe = title(beat[o].move)
    const steps = [
      row('damage', 'damage', `${name}${back ? ' strikes back' : ', base damage'}`, c.base),
      x.power && row('power', 'power', `${tl('power', 'Power')} ${lvl}k`, v('power')),
      x.guard && row('shield', 'guard', `Blocked by ${tl('move:' + beat[o].move, foe)}`, v('guard')),
      x.antiair && row('air', 'air', `Catches a ${tl('air', 'flier')}`, v('antiair')),
      x.open && row('power', 'move:charge', `Rival wide open: ${tl('move:' + beat[o].move, foe)}`, v('open')),
      x.flank && row('flank', 'flank', `${tl('flank', 'Flank')}: from another lane`, v('flank')),
      x.dive && row('dive', 'dive', `${tl('dive', 'Dive')} from the air`, v('dive')),
      x.wear &&
        row('wear', 'wear', `${tl('wear', show.match.rules === 3 ? 'Tired' : 'Wear')}: used again too soon`, v('wear')),
      x.late && row('speed', 'late', `${tl('late', 'Second to land')}: ${foe} was faster`, v('late')),
      x.heat &&
        row('meltdown', 'meltdown', tl(n > 15 ? 'overtime' : 'meltdown', n > 15 ? 'Overtime' : 'Meltdown'), v('heat')),
      c.limit && row('shield', 'damage', 'Most one blow may take', '≤' + c.limit),
      c.wall && row('wall', 'wall', `${tl('wall', 'Wall splat')}`, '+' + c.wall),
    ].filter(Boolean)
    return {
      ...head,
      html: `<ol class="sum">${steps.join('')}<li class="tot"><span></span><div>Total</div><b>${event.dmg}</b></li></ol>`,
    }
  }

  return { hints }
}
