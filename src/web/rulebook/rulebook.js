import { FIELD, FLAG, SIGN, holds, num, parse, sentence } from './conditions.js'
import { GLOSSARY, NONE, cardOf, link } from './glossary.js'
import { icon } from './icons.js'
import { KIND, esc, title } from './names.js'

/**
 * Explains the game on screen with the numbers of the engine, so a rule card can never disagree with a fight.
 * rules: today's rules. before(version): the rules of older matches. art(move): its picture. names(side): both fighters.
 */
export function makeRules({ rules, before, art = () => '', names = () => ['this fighter', 'the rival'] }) {
  let R = null
  let base = null
  const newest = Promise.resolve(rules).then(r => (R = base = r))

  /** An older match is explained with the rules it was fought with: 1 is from before the three heights, 2 still had stamina. */
  const use = async (start, old, version = 1) => {
    base = await (version < 3 && before ? before(version) : newest)
    const all = old ? { ...base, patience: 2, meltdown: { ...base.meltdown, patience: 0 } } : base
    R = start
      ? {
          ...all,
          scrap_stamina: start.stamina,
          moves: {
            ...base.moves,
            scrap: {
              ...base.moves.scrap,
              dmg: start.dmg,
              text: base.moves.scrap.text.replace(
                / If it lands:.*/,
                start.stamina ? ` If it lands: +${start.stamina} stamina.` : '',
              ),
            },
          },
        }
      : all
  }
  /** A move as a small picture. */
  const chip = m =>
    m === 'stunned'
      ? `<span class="mvi" data-t="stunned">${icon('stunned')}</span>`
      : m === 'none'
        ? '<span class="lit">nothing</span>'
        : `<span class="mvi k-${KIND[m] || 'move'}" data-t="move:${m}" aria-label="${title(m)}">${art(m) || esc(title(m))}</span>`
  const value = (f, v) => (/_last$/.test(f) ? chip(v) : `<b>${esc(num(f, v))}</b>`)
  const operand = (f, now) => {
    const [ic, who] = FIELD[f]
    return `<span class="opd ${who}" data-t="f:${f}">${f === 'hp_lead' ? `${icon('hp')}<em>−</em><span class="opd foe">${icon('hp')}</span>` : icon(ic)}${now === undefined || FLAG(f) ? '' : `<small>${/_last$/.test(f) ? esc(title(String(now))) : esc(num(f, now))}</small>`}</span>`
  }
  function test(t, saw) {
    if (t.raw) return `<span class="ts"><b>${esc(t.raw)}</b></span>`
    const ok = holds(t, saw)
    const cls = ok === undefined ? '' : ok ? 'ok' : 'no'
    if (FLAG(t.f))
      return `<span class="ts ${cls}">${(t.op === '!=') === (t.v[0].toLowerCase() === 'true') ? '<b class="not">not</b>' : ''}${operand(t.f)}</span>`
    return `<span class="ts ${cls}">${operand(t.f, saw?.[t.f])}<b class="sg">${SIGN[t.op]}</b>${t.v.map(v => (FIELD[v] ? operand(v, saw?.[v]) : value(t.f, v))).join('<em>/</em>')}</span>`
  }
  /** A condition as icons. With saw, the values the gate saw stand next to their icons, and every test says whether it held. */
  const cond = (s, saw) =>
    `<span class="cond" data-t="test" data-x="${esc(s)}" aria-label="${esc(sentence(s, ['me', 'the rival']))}">${parse(
      s,
    )
      .map(
        p =>
          `<span class="all">${p.map((t, i) => (i ? `<span class="with"><b class="and">+</b>${test(t, saw)}</span>` : test(t, saw))).join('')}</span>`,
      )
      .join('<b class="or">or</b>')}</span>`

  const stat = (k, v, label) => `<span class="st" data-t="${k}" aria-label="${label}">${icon(k)}<b>${v}</b></span>`
  /** Three bars, one per height: lit where an attack hits, blue where a guard holds. */
  const heights = x => {
    const at = x.hits || x.guards
    return `<span class="st" data-t="height" aria-label="${x.hits ? 'hits' : 'guards'} ${at.join(', ')}"><svg class="ic hts" viewBox="0 0 20 24">${['high', 'mid', 'low'].map((h, i) => `<rect x="1" y="${1 + i * 8}" width="18" height="6" rx="1" ${at.includes(h) ? `class="${x.hits ? 'on' : 'on gd'}"` : ''}/>`).join('')}</svg></span>`
  }
  /** Numbers of a move as icons: damage, range, speed and so on. */
  function stats(m, all) {
    const x = R?.moves[m]
    if (!x) return ''
    if (m === 'scrap' && !all)
      return `<span class="stats">${stat('damage', x.dmg, 'damage')}${R.scrap_stamina ? stat('stamina', '+' + R.scrap_stamina, 'stamina when it lands') : ''}</span>`
    const s = []
    if (all && x.cost != null && m !== 'scrap') s.push(stat('stamina', x.cost, 'cost'))
    if (x.dmg) s.push(stat('damage', x.dmg, 'damage'))
    if (x.range) s.push(stat('range', x.range > 11 ? '∞' : x.range, 'range'))
    if (x.speed !== undefined) s.push(stat('speed', x.speed, 'speed'))
    if (x.hits || x.guards) s.push(heights(x))
    if (all && x.push) s.push(stat('push', x.push, 'push'))
    if (x.stun) s.push(stat('stunned', '', 'knocks down'))
    if (!x.dmg && x.kind === 'guard') s.push(stat('shield', '', 'guard').replace('data-t="shield"', 'data-t="guard"'))
    if (m === 'scrap' && R.scrap_stamina) s.push(stat('stamina', '+' + R.scrap_stamina, 'stamina when it lands'))
    if (m === 'charge')
      s.push(
        stat('power', '+' + (R.power.charge || 1), 'power'),
        ...(R.version ? [] : [stat('stamina', '+3', 'stamina')]),
      )
    if (m === 'nibble') s.push(stat('hp', '+' + (/heal (\d+)/.exec(x.text)?.[1] || ''), 'health'))
    if (m === 'fly') s.push(stat('air', '', 'flying'))
    if (m === 'dash') s.push(stat('distance', '−' + x.step, 'distance'))
    if (m === 'sidestep') s.push(stat('lane', '±1', 'lane'))
    if (x.uses && all) s.push(stat('uses', x.uses + '×', 'uses'))
    return `<span class="stats">${s.join('')}</span>`
  }
  const moveCard = m => ({
    art: art(m === 'stunned' ? 'kneel' : m),
    kind: KIND[m],
    title: title(m),
    html: `${stats(m, true)}<p>${link(R?.moves[m]?.text || '', 'move:' + m)}</p>`,
  })
  /** The card behind a data-t key. d is the dataset of the element that asked. */
  function explain(key, d, side) {
    if (key.startsWith('move:')) {
      const m = key.slice(5)
      return m === 'stunned' ? explain('stunned', d, side) : moveCard(m === 'rest' || m === 'retreat' ? 'charge' : m)
    }
    if (key === 'start') {
      const c = moveCard('scrap')
      const [, , text] = GLOSSARY.start(R || NONE)
      return {
        ...c,
        title: 'START',
        html: `<p>${link(text, 'start')}</p><p class="two">${icon('damage')} <b>${R?.moves.scrap.dmg}</b> damage${R?.scrap_stamina ? `${icon('stamina')} <b>+${R.scrap_stamina}</b> if it lands` : ''}</p>`,
      }
    }
    if (key === 'test') {
      const s = sentence(d.x, names(side))
      return {
        icon: 'gate',
        title: 'Condition',
        html: `<div class="big">${cond(d.x)}</div><p>True when ${link(s, '')}.</p><p class="why">Filled icons are ${esc(names(side)[0])}, outlined icons are ${esc(names(side)[1])}. A plus means both must be true.</p>`,
      }
    }
    const f = key.startsWith('f:') ? key.slice(2) : null
    const k = f ? cardOf(f) : key
    const g = GLOSSARY[k]
    if (!g) return null
    const [ic, name, text] = g(R || NONE)
    const who = f && FIELD[f][1]
    return {
      icon: ic,
      who,
      title: who && k !== 'lead' ? `${names(side)[who === 'me' ? 0 : 1]}: ${name.toLowerCase()}` : name,
      html: `<p>${link(text, k)}</p>`,
    }
  }
  return {
    use,
    cond,
    stats,
    link,
    explain,
    moveCard,
    sentence,
    get data() {
      return R
    },
  }
}
