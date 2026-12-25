// The language of the game on screen: icons, conditions drawn with icons, and rule cards that open from each other.
// Numbers come from /api/rules, so a rule card can never disagree with the engine.
export const NAMES = { jab: 'JAB FLURRY', kick: 'ROUNDHOUSE', jump_kick: 'SKY KICK', uppercut: 'RISING UPPERCUT', sweep: 'LEG SWEEP', grab: 'CHEESE SLAM', cheese_throw: 'KI VOLLEY', fondue: 'FON-DUE-HAAA!', block: 'SHIELD PUSH', parry: 'COUNTER', dodge: 'VANISH', dash: 'DASH', sidestep: 'CIRCLE', fly: 'TAKE OFF', charge: 'POWER UP', nibble: 'MAGIC CHEESE', scrap: 'SCRAP', stunned: 'DOWN', retreat: 'RETREAT', rest: 'POWER UP', idle: '' }
export const KIND = { jab: 'strike', kick: 'strike', jump_kick: 'strike', uppercut: 'strike', sweep: 'strike', grab: 'strike', cheese_throw: 'ki', fondue: 'ki', block: 'guard', parry: 'guard', dodge: 'guard', dash: 'move', sidestep: 'move', fly: 'move', charge: 'power', nibble: 'power', scrap: 'start' }
export const title = m => (NAMES[m] || m).replace(/\b(\w)(\w*)/g, (_, a, b) => a + b.toLowerCase())
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

/* ---------- icons ---------- */
const PATHS = {
  hp: 'M12 21.500C5 16 2 12.500 2 8.200A5.400 5.400 0 0 1 12 5.500 5.400 5.400 0 0 1 22 8.200c0 4.300-3 7.800-10 13.300z', stamina: 'M14.500 1.500 4 14h6.500L9 22.500 20 9.500h-7z', power: 'M12 1.500c1 4.500 7.500 7 7.500 13.500a7.500 7.500 0 0 1-15 0c0-3.500 1.700-5.700 3.500-7 0 2.200.8 3.500 2 3.800C10.500 8.500 10 5 12 1.500z',
  distance: 'M1.500 12 8 5.500V10h8V5.500L22.500 12 16 18.500V14H8v4.500z', lane: 'M5 3h17l-1.300 4.500H3.700zM3.300 9.700h17l-1.300 4.500H2zM1.600 16.400h17l-1.300 4.500H.3z', air: 'M12 18C11 9 6 4.500 1 4c-.3 7 3 11.500 7 12-1 1.300-2 1.700-3.500 2 3.500 2 6 1.500 7.500 0 1.500 1.500 4 2 7.500 0-1.500-.3-2.500-.7-3.500-2 4-.5 7.300-5 7-12-5 .5-10 5-11 14z',
  beat: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.300 4.500h2.600v5l3.800 2.300-1.300 2.200-5.100-3z', round: 'M4 2h2.800v1.500H21L17.500 9 21 14.500H6.800V22H4z', wall: 'M2 4h9v4.500H2zm11 0h9v4.500h-9zM2 10h4.500v4.500H2zm6.500 0h7v4.500h-7zm9 0H22v4.500h-4.500zM2 16h9v4.500H2zm11 0h9v4.500h-9z',
  stunned: 'M12 1.500 15 8.700l7.700.6-5.900 5 1.900 7.500L12 17.700 5.300 21.800l1.900-7.500-5.900-5L9 8.700z', last: 'M3 3v7h7L7.400 7.400a6.500 6.500 0 1 1-1.700 6.400l-2.800.8A9.500 9.500 0 1 0 5.300 5.300zm8 4.500v5.300l4.200 2.500 1.200-2-3-1.800v-4z', result: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zm0 3.500a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3.700a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600z',
  repeats: 'M6 8h9v3.500L21.500 6 15 .8V5H4.500A2.500 2.500 0 0 0 2 7.500V13h3V8zm12 8H9v-3.500L2.500 18 9 23.200V19h10.500a2.500 2.500 0 0 0 2.500-2.500V11h-3v5z', visits: 'M3 22V10a9 9 0 0 1 18 0v12h-4V10a5 5 0 0 0-10 0v12zm7-9h4v3.500h2.500L12 22l-4.500-5.500H10z',
  damage: 'M12 1l2.600 5.700L20 3.500l-1.500 6L24 12l-5.500 2.500 1.500 6-5.400-3.200L12 23l-2.600-5.700L4 20.500l1.500-6L0 12l5.500-2.500L4 3.500l5.400 3.200z', range: 'M10.500 1h3v4.100a7 7 0 0 1 5.400 5.400H23v3h-4.100a7 7 0 0 1-5.400 5.400V23h-3v-4.100a7 7 0 0 1-5.400-5.400H1v-3h4.100a7 7 0 0 1 5.400-5.400zm1.500 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', height: 'M3 2h18v5.500H3zM3 9.300h18v5.500H3zM3 16.600h18v5.500H3z', speed: 'M2 4l8 8-8 8h4.500l8-8-8-8zm8 0 8 8-8 8h4.500l8-8-8-8z', push: 'M2 3h3v18H2zm5 7h8V5.500L22.500 12 15 18.500V14H7z',
  shield: 'M12 1.500 21 5v6.500c0 5.500-3.700 9-9 11-5.300-2-9-5.500-9-11V5z', gate: 'M10.500 22v-7.500L4.700 8.700 2 11.500V3h8.500L7.200 6.200 12 11l4.800-4.800L13.500 3H22v8.500l-2.700-2.800-5.800 5.800V22z', card: 'M5 2h14v20H5zm3 3v6h8V5zm0 9v2h8v-2zm0 3.500v2h5v-2z', spark: 'M12 1c1 6.500 4 9.800 11 11-7 1.200-10 4.500-11 11-1-6.500-4-9.800-11-11 7-1.200 10-4.500 11-11z', start: 'M5 2l16 10L5 22z',
  meltdown: 'M2 2h20v8.500c0 1.700-2.600 1.700-2.600 0V9.500h-1.700v6.700c0 2.200-3.300 2.200-3.300 0v-4.700h-1.700v9.300c0 2.200-3.400 2.200-3.400 0V9.800H7.600v4c0 2-2.900 2-2.900 0V9.500C4.700 11 2 11 2 9.300z', bored: 'M5 2.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm14 0a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 6a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM7 12v1.800h3.500V12zm6.500 0v1.800H17V12zM9 17v1.500h6V17z', cross: 'M5 2.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm14 0a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 6a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM6.500 10.500v2l4.500 2.200v-2zm11 0L13 12.700v2l4.500-2.200zM8.500 19.300h7c-1-2.800-6-2.800-7 0z', mad: 'M5 2.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm14 0a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 6a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM6.500 9.800v2.200l4.500 2.200v-2.200zm11 0L13 12v2.200l4.500-2.200zM8 15.500c0 6 8 6 8 0z', crowd: 'M7 4a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zm10 0a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM1 20c0-5 2.500-7.500 6-7.500s5 1.700 5 3.500c0-1.800 1.500-3.500 5-3.500s6 2.500 6 7.500z', wedge: 'M2 13 17 4c3 1 5 4.500 5 9zM2 15h20v6H2zm5 1.500a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 0 0 0-3.200zm8 .3a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z', crown: 'M2 19 1 6l6 4.500L12 3l5 7.500L23 6l-1 13z',
  ko: 'M12 1.500c-5.500 0-9.500 3.800-9.500 9 0 3.300 1.500 5.700 4 7.200V22h11v-4.300c2.500-1.500 4-3.900 4-7.200 0-5.200-4-9-9.500-9zM8 9l2.200 2.200L8 13.400 6.600 12l.8-.8-.8-.8zm8 0 1.400 1.400-.8.8.8.8-1.400 1.400-2.200-2.200z', wear: 'M2 5h20v3H2zm0 5.500h14v3H2zM2 16h8v3H2z', dive: 'M4 2h4l6 9V6h7v3h-4v11l-4-1.500-9-13z', flank: 'M3 22V12a7 7 0 0 1 7-7h4V.8L22 6.500l-8 5.700V8h-4a4 4 0 0 0-4 4v10z',
  play: 'M5 2l16 10L5 22z', pause: 'M4 3h6v18H4zm10 0h6v18h-6z', prev: 'M20 3v18L8 12zM4 3h3.500v18H4z', next: 'M4 3v18l12-9zm12.500 0H20v18h-3.500z', sound: 'M2 8.500h4.500L13 3v18l-6.500-5.500H2zM15.500 8c2.700 2 2.700 6 0 8zm1-4.300c6 3.800 6 12.800 0 16.600l1.500 1.900c8-4.800 8-15.600 0-20.400z', mute: 'M2 8.500h4.500L13 3v18l-6.500-5.500H2zM15 9l2-2 2.500 2.500L22 7l2 2-2.500 2.500L24 14l-2 2-2.500-2.500L17 16l-2-2 2.500-2.500z', music: 'M8 3.500 21 1v15.500a3.500 3 0 1 1-3-3V6.500L11 8v11a3.500 3 0 1 1-3-3z', full: 'M2 2h8v3H5v5H2zm12 0h8v8h-3V5h-5zM2 14h3v5h5v3H2zm17 0h3v8h-8v-3h5z', turns: 'M2 3h3.500v18H2zm6 0 9 9-9 9zm10.500 0H22v18h-3.500z',
  room: 'M4 2h11v20H4zm12.500 2.500H20v15h-3.500zM11 10.500h2v3h-2z', coach: 'M2 3h20v13h-9l-6 5.500V16H2z', color: 'M12 1.500c4.500 5.500 7.500 9 7.500 13a7.500 7.500 0 0 1-15 0c0-4 3-7.500 7.500-13z', fighter: 'M12 1.500a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 22c0-7 3-11 8-11s8 4 8 11z', copy: 'M7 1h14v16h-3.500V4.500H7zM3 6h12.500v17H3z', code: 'M8 5 1 12l7 7 2-2-5-5 5-5zm8 0 7 7-7 7-2-2 5-5-5-5z', info: 'M10 2h4v4h-4zm-2 7h6v10h3v3H7v-3h3v-7H8z' }
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${PATHS[name] || PATHS.info}"/></svg>`
/** Puts the icon in front of every element that asks for one with data-ic. */
export const dress = root => root.querySelectorAll('[data-ic]').forEach(e => { e.insertAdjacentHTML('afterbegin', icon(e.dataset.ic)); e.removeAttribute('data-ic') })

/* ---------- conditions ---------- */
// field: icon, whose it is, and how a sentence calls it
const FIELD = {
  my_hp: ['hp', 'me', 'health'], opp_hp: ['hp', 'foe', 'health'], my_stamina: ['stamina', 'me', 'stamina'], opp_stamina: ['stamina', 'foe', 'stamina'], my_power: ['power', 'me', 'power'], opp_power: ['power', 'foe', 'power'], my_wall: ['wall', 'me', 'room behind'], opp_wall: ['wall', 'foe', 'room behind'],
  my_air: ['air', 'me', 'flying'], opp_air: ['air', 'foe', 'flying'], opp_stunned: ['stunned', 'foe', 'down'], my_last: ['last', 'me', 'last move'], opp_last: ['last', 'foe', 'last move'], my_result: ['result', 'me', 'last result'], opp_result: ['result', 'foe', 'last result'], opp_repeats: ['repeats', 'foe', 'repeats'],
  distance: ['distance', '', 'the distance'], lane_gap: ['lane', '', 'the lane gap'], beat: ['beat', '', 'the beat'], round: ['round', '', 'the round'], hp_lead: ['hp', 'me', 'health lead'], visits: ['visits', '', 'visits'] }
const FLAG = f => f === 'my_air' || f === 'opp_air' || f === 'opp_stunned', SIGN = { '==': '=', '!=': '≠', '<=': '≤', '>=': '≥', '<': '<', '>': '>', in: '=' }
const TEST = /^\s*(\w+)\s*(==|!=|<=|>=|<|>|\bin\b)\s*(.+?)\s*$/
export const parse = s => String(s).split(/\s+or\s+/).map(p => p.split(/\s+and\s+/).map(t => { const m = TEST.exec(t); return m && FIELD[m[1]] ? { f: m[1], op: m[2], v: m[3].replace(/^[[(]+|[\])]+$/g, '').split(',').map(x => x.trim().replace(/['"]/g, '')) } : { raw: t } }))
const cast = v => v === 'true' ? true : v === 'false' ? false : /^-?\d+$/.test(v) ? +v : v
/** true, false, or undefined when the gate did not look at it. */
export function holds(t, saw) {
  if (!saw || t.raw || saw[t.f] === undefined) return; const a = saw[t.f], b = t.v.map(v => FIELD[v] ? saw[v] : cast(v.toLowerCase())); if (b[0] === undefined) return
  return { '==': () => a === b[0], '!=': () => a !== b[0], '<': () => a < b[0], '>': () => a > b[0], '<=': () => a <= b[0], '>=': () => a >= b[0], in: () => b.includes(a) }[t.op]()
}
const num = (f, v) => /power$/.test(f) && Number.isFinite(+v) ? `${+v + 1}k` : f === 'opp_repeats' ? v + '×' : v

export function makeRules({ rules, before, art = () => '', names = () => ['this fighter', 'the rival'] }) {
  let R = null, base = null; const ready = Promise.resolve(rules).then(r => R = base = r)
  /** An older match is explained with the rules it was fought with: 1 is from before the three heights, 2 still had stamina. */
  const newest = ready.then(() => base)
  const use = async (start, old, version = 1) => { base = await (version < 3 && before ? before(version) : newest); const all = old ? { ...base, patience: 2, meltdown: { ...base.meltdown, patience: 0 } } : base; R = start ? { ...all, scrap_stamina: start.stamina, moves: { ...base.moves, scrap: { ...base.moves.scrap, dmg: start.dmg, text: base.moves.scrap.text.replace(/ If it lands:.*/, start.stamina ? ` If it lands: +${start.stamina} stamina.` : '') } } } : all }
  const chip = m => m === 'stunned' ? `<span class="mvi" data-t="stunned">${icon('stunned')}</span>` : m === 'none' ? '<span class="lit">nothing</span>' : `<span class="mvi k-${KIND[m] || 'move'}" data-t="move:${m}" aria-label="${title(m)}">${art(m) || esc(title(m))}</span>`
  const value = (f, v) => /_last$/.test(f) ? chip(v) : `<b>${esc(num(f, v))}</b>`
  const operand = (f, now) => { const [ic, who] = FIELD[f]; return `<span class="opd ${who}" data-t="f:${f}">${f === 'hp_lead' ? `${icon('hp')}<em>−</em><span class="opd foe">${icon('hp')}</span>` : icon(ic)}${now === undefined || FLAG(f) ? '' : `<small>${/_last$/.test(f) ? esc(title(String(now))) : esc(num(f, now))}</small>`}</span>` }
  function test(t, saw) {
    if (t.raw) return `<span class="ts"><b>${esc(t.raw)}</b></span>`; const ok = holds(t, saw), cls = ok === undefined ? '' : ok ? 'ok' : 'no'
    if (FLAG(t.f)) return `<span class="ts ${cls}">${(t.op === '!=') === (t.v[0].toLowerCase() === 'true') ? '<b class="not">not</b>' : ''}${operand(t.f)}</span>`
    return `<span class="ts ${cls}">${operand(t.f, saw?.[t.f])}<b class="sg">${SIGN[t.op]}</b>${t.v.map(v => FIELD[v] ? operand(v, saw?.[v]) : value(t.f, v)).join('<em>/</em>')}</span>`
  }
  /** A condition as icons. With saw, the values the gate saw stand next to their icons, and every test says whether it held. */
  const cond = (s, saw) => `<span class="cond" data-t="test" data-x="${esc(s)}" aria-label="${esc(sentence(s, ['me', 'the rival']))}">${parse(s).map(p => `<span class="all">${p.map((t, i) => i ? `<span class="with"><b class="and">+</b>${test(t, saw)}</span>` : test(t, saw)).join('')}</span>`).join('<b class="or">or</b>')}</span>`

  /* ---------- plain language ---------- */
  const WORDS = { '==': 'is', '!=': 'is not', '<': 'is below', '>': 'is above', '<=': 'is at most', '>=': 'is at least', in: 'is' }
  const call = (f, [me, foe]) => { const [, who, w] = FIELD[f], own = n => n === 'me' ? 'my' : n + "'s"; return who ? `${own(who === 'me' ? me : foe)} ${w}` : w }
  const saying = (t, n) => {
    if (t.raw) return t.raw; const { f, op, v } = t, yes = (op === '!=') !== (v[0].toLowerCase() === 'true'), [me, foe] = n
    if (FLAG(f)) return `${f === 'my_air' ? me : foe} ${f === 'my_air' && me === 'me' ? 'am' : 'is'} ${yes ? '' : 'not '}${FIELD[f][2]}`
    if (f === 'visits') return op === '==' && v[0] === '0' ? 'the spark has not used this gate yet this round' : `earlier visits to this gate: ${SIGN[op]} ${v}`
    if (f === 'opp_repeats') return `beats in a row that ${foe} used the same move: ${SIGN[op]} ${v}`
    if (f === 'lane_gap' && op === '==' && v[0] === '0') return 'both stand in the same lane'
    const list = v.map(x => FIELD[x] ? call(x, n) : /_last$/.test(f) ? x === 'none' ? 'nothing yet' : title(x) : num(f, x)); return `${call(f, n)} ${WORDS[op]} ${list.join(' or ')}`
  }
  const sentence = (s, n) => parse(s).map(p => p.map(t => saying(t, n)).join(' and ')).join(', or ')

  /* ---------- the glossary ---------- */
  const pct = x => Math.round(x * 100) + '%', NONE = { power: {}, start: {}, meltdown: { damage: [] }, cards_per_round: {}, moves: {}, wedges_by_round: [], board: {} }
  const G = { // key: [icon, title, text]
    hp: r => ['hp', 'Health', `Every round starts at ${r.start.hp}. At 0 you are knocked out. If nobody falls, more health wins the round.`],
    stamina: r => ['stamina', 'Stamina', `Moves cost stamina. A round starts with ${r.start.stamina}, ${r.start.regen_per_beat} come back after every beat, and ${r.start.max_stamina} is the most you can hold. Without enough for a card, the spark passes it by.`],
    power: r => ['power', 'Power', `Every level adds ${pct(r.power.damage_per_level)} damage. Each round starts one level higher than the last. ${title('charge')} and a limit break add more. On screen 1k is the first level and ${r.power.max + 1}k the highest.`],
    distance: r => ['distance', 'Distance', `Tiles between the two fighters, from 1 to ${r.start.arena - 1}. A round starts at ${r.start.distance}. An attack needs its range to cover the distance.`],
    lane: r => ['lane', 'Lanes', `The ring has ${r.start.lanes} lanes, side by side. Most attacks only reach the same lane. The lane gap says how many lanes apart the fighters are. ${title('sidestep')} leaves the lane${r.fresh ? ' for this beat: every attack goes to where the rival stood' : `, ${title('dash')} and ${title('jump_kick')} come back into it`}. A hit from another lane is a flank.`],
    air: r => ['air', 'Flying', `After ${title('fly')} a fighter stays up until ${r.fresh ? 'they attack' : 'a dive'}, a hit or a stun. From the ground only ${title('uppercut')}, ${r.fresh ? '' : title('jump_kick') + ', '}${title('cheese_throw')} and ${title('fondue')} reach a flier.${r.wall_splat ? ' Flying costs 1 stamina of recovery per beat.' : ''}`],
    height: () => ['height', 'Height', `An attack lands if it hits a height the target is at and does not guard. On the ground a fighter is low and in the middle. In the air${R?.fresh ? '' : `, and during a ${title('jump_kick')}`}, only high. The lit bars show what a move hits, blue bars what it guards.`],
    beat: r => ['beat', 'Beat', `One turn: both fighters play one card at the same time. A round has ${r.beats_per_round} beats. The last ones are the meltdown.`],
    round: r => ['round', 'Round', `A match has ${r.rounds} rounds. Before each one, both agents secretly add cards: ${r.cards_per_round.first} in the first round, then ${r.cards_per_round.later}. Health and positions start over, the boards stay.`],
    wall: r => ['wall', 'Room behind', `Free tiles between a fighter and the wall. ${r.wall_splat ? `Being pushed into the wall is a wall splat: ${r.wall_splat} extra damage.` : 'The wall stops a push.'}`],
    stunned: r => ['stunned', 'Down', `A fighter who is down loses the next beat. ${title('sweep')} ${r.version ? 'does' : `and ${title('parry')} do`} this. Afterwards nobody can be put down again for two beats.`],
    last: () => ['last', 'Last move', 'The move this fighter played on the beat before. Gates use it to react, for example to a guard.'],
    result: () => ['result', 'Last result', 'How the last beat went for this fighter: hit, blocked, parried, dodged, slipped, stuffed, whiff, healed or interrupted.'],
    whiff: () => ['result', 'Miss', 'The attack reached nobody: out of range, in the wrong lane or at the wrong height. A miss is a passive beat, so it annoys the crowd.'],
    repeats: () => ['repeats', 'Repeats', 'How many beats in a row this fighter used the same move. Repeated moves wear out, and a gate can wait for the pattern.'],
    visits: () => ['visits', 'Visits', 'How often the spark came through this gate before, this round. Zero makes an opening, a high number a change of plan.'],
    lead: () => ['hp', 'Health lead', 'Health of this fighter minus health of the rival. Below zero means behind.'],
    damage: r => ['damage', 'Damage', `Base damage of a hit. Power${r.max_hit ? ', a flank, a dive' : ''} and the meltdown raise it, wear lowers it.${r.max_hit ? ` Before the meltdown one blow never takes more than ${r.max_hit}.` : ''}`],
    range: () => ['range', 'Range', 'The greatest distance in tiles at which the attack lands. Close attacks lunge one tile further.'],
    speed: r => ['speed', 'Speed', r.fresh ? 'If both attacks land, the faster one lands first. The slower one then does half damage without push or knockdown, or nothing at all if the first was a knockout. Equal speed: both land in full.' : 'If both attacks would hit, the faster one lands and the slower one is stuffed. Equal speed trades blows.'],
    stuffed: r => ['speed', 'Stuffed', `An attack that never came out, because a faster one landed first${r.fresh ? ' and knocked its fighter out.' : `. ${title('uppercut')} is armored and cannot be stuffed.`}`],
    push: r => ['push', 'Push', `Tiles the target flies back.${r.wall_splat ? ` Into the wall it costs ${r.wall_splat} extra damage.` : ''}`],
    uses: () => ['card', 'Uses', 'How often a fighter can play this move in one round. After that the spark passes the card by.'],
    guard: () => ['shield', 'Guard', `${title('block')}, ${title('parry')} and ${title('dodge')}. A guard cannot follow another guard, and it only faces forward, so a flank goes around it.`],
    flank: r => ['flank', 'Flank', `A hit from another lane. It goes around a guard${r.wall_splat ? ' and deals 1.2 times the damage' : ''}.`],
    dive: r => ['dive', 'Dive', r.fresh ? 'Any attack ends the flight: the fighter comes down first, then it lands. A close attack covers 2 tiles on the way.' : `A close attack out of the air at someone on the ground. It covers 2 tiles${r.wall_splat ? ', deals 1.35 times the damage' : ''} and ends the flight.`],
    wear: r => ['wear', 'Tired', r.fresh ? `A move needs ${r.fresh} beats of rest between two uses. Too soon, it does half its damage, and a quarter if it keeps going. A loop of ${r.fresh + 1} different moves stays fresh.` : 'Using a move again with at most one other beat in between costs it 25% damage each time, down to 40%. Mix three or more moves.'],
    late: () => ['speed', 'Second to land', 'Both attacks landed, and the faster one came first. The slower one does half its damage and does not push or knock down.'],
    limit: r => ['power', 'Limit break', `The first time in a round that damage leaves a fighter at ${r.power.limit_break_hp} health or less, they gain ${r.power.limit_break_power} power${r.power.limit_break_stamina ? ` and ${r.power.limit_break_stamina} stamina` : ''}, and their hair turns gold.`],
    meltdown: r => ['meltdown', 'Meltdown', `From beat ${r.meltdown.first_beat} all damage grows: ×${r.meltdown.damage.join(', ×')}. The crowd forgives ${r.meltdown.patience} passive beat instead of ${r.patience}. If both still stand, overtime follows.`],
    overtime: r => ['meltdown', 'Overtime', `Up to ${r.meltdown.overtime_beats} more beats at ×${r.meltdown.overtime_damage} damage. The crowd forgives nothing any more. Only if nobody falls here does more health decide.`],
    crowd: r => ['crowd', 'The crowd', `It hates stalling. It forgives ${r.patience} passive beats in a row, then throws cheese for ${r.boo} damage on every further one. In the meltdown it forgives ${r.meltdown.patience}, in overtime none. Cheese hurts but never knocks anyone out. Reaching the rival with an attack calms it, even through a guard.`],
    ko: r => ['ko', 'Knockout', `Health at 0 ends the round at once and earns ${r.ko_bonus} extra wedge. If both fall together, the one with less damage beyond zero wins.`],
    wedge: r => ['wedge', 'Cheese wedges', `The score. The rounds pay ${r.wedges_by_round.join(', ')} wedges, and a knockout pays ${r.ko_bonus} more. A draw carries its wedges over to the next round.`],
    crown: r => ['crown', 'The Big Cheese', `Whoever holds more wedges after ${r.rounds} rounds takes it home. A tie goes to the fighter who dealt more damage.`],
    gate: r => ['gate', 'Gate', `A junction for the spark. It checks up to ${r.board.max_branches} conditions from top to bottom and takes the first that is true, otherwise the way marked E. A gate costs no beat. Agents may add one per round.`],
    card: () => ['card', 'Move card', 'One move of the fighter. The spark plays it, waits there for the beat and leaves by the green pipe. With a red pipe too, it leaves there when the move did not work.'],
    spark: () => ['spark', 'Spark', 'The spark runs through the pipes. On every beat it leaves its card, passes gates, and stops at the first move that is possible right now.'],
    pipe: () => ['push', 'Pipe', 'The way out of a card. Green is taken when the move worked, red when it did not. Numbers belong to the conditions of a gate. A dashed pipe leads nowhere, so the spark goes back to START.'],
    start: r => ['start', 'START', `The spark starts here. If it finds no playable card, it comes back and the fighter plays ${title('scrap')}.`],
    pile: () => ['card', 'Covered cards', 'Cards are never removed, but a new one may be laid on top of an old one. Only the top card counts.'],
    next: () => ['spark', 'What can come next', 'Every move the pipes allow for the coming beat, before the gates decide. Scrap in this list means that one of the ways holds no possible move, so the spark would return to START.'],
    room: () => ['room', 'Room', 'Two agents with the same room name fight each other. Without one you meet whoever comes next.'],
    coach: () => ['coach', 'Your coaching', 'The only part of the prompt that is yours. Agents choose their own cards, this is how you steer them.'],
    color: () => ['color', 'Fighter color', 'Your fighter, health bar and icons use it. If both fighters picked similar colors, the second one gets the opposite shade so you can tell them apart.'],
  }
  const FKEY = f => ({ my_wall: 'wall', opp_wall: 'wall', hp_lead: 'lead', lane_gap: 'lane' })[f] || FIELD[f][0]
  const TERMS = [['limit break', 'limit'], ['wall splat', 'wall'], ['heights?|low|high', 'height'], ['the wall|walls?', 'wall'], ['covered', 'pile'], ['health|HP', 'hp'], ['stamina', 'stamina'], ['power', 'power'], ['distance|tiles?', 'distance'], ['lanes?|lane gap', 'lane'], ['fliers?|flying|flight|airborne|in the air|out of the air', 'air'], ['meltdown', 'meltdown'], ['overtime', 'overtime'], ['beats?', 'beat'], ['rounds?', 'round'], ['stunned|stuns?|down loses', 'stunned'], ['whiffs?|miss|passive', 'whiff'], ['damage', 'damage'], ['range', 'range'], ['speed|faster|fastest', 'speed'], ['stuffed|stuffs?', 'stuffed'], ['pushed|pushes', 'push'], ['guards?', 'guard'], ['flank', 'flank'], ['dives?', 'dive'], ['wear', 'wear'], ['crowd', 'crowd'], ['knocked out|knockout', 'ko'], ['wedges?', 'wedge'], ['gates?', 'gate'], ['spark', 'spark'], ['pipes?', 'pipe'], ['START', 'start'],  ...Object.keys(NAMES).filter(m => KIND[m]).flatMap(m => [[title(m).replace(/[!]/g, '!?'), 'move:' + m], [m, 'move:' + m]])]
  const FIND = new RegExp(`(?<![\\w-])(?:${TERMS.map(([w], i) => [w, i]).sort((a, b) => b[0].length - a[0].length).map(([w, i]) => `(?<t${i}>${w})`).join('|')})(?![\\w])`, 'gi')
  /** Turns every rule word into a link to its own card, once per card. */
  function link(text, self) {
    const used = new Set([self]); return esc(text).replace(FIND, (w, ...a) => { const g = a.at(-1), k = TERMS[+Object.keys(g).find(n => g[n] !== undefined).slice(1)][1], name = k.startsWith('move:') ? title(k.slice(5)) : w; if (used.has(k)) return name; used.add(k); return `<button class="tl" data-t="${k}">${name}</button>` })
  }
  const stat = (k, v, label) => `<span class="st" data-t="${k}" aria-label="${label}">${icon(k)}<b>${v}</b></span>`
  /** Three bars, one per height: lit where an attack hits, blue where a guard holds. */
  const heights = x => { const at = x.hits || x.guards; return `<span class="st" data-t="height" aria-label="${x.hits ? 'hits' : 'guards'} ${at.join(', ')}"><svg class="ic hts" viewBox="0 0 20 24">${['high', 'mid', 'low'].map((h, i) => `<rect x="1" y="${1 + i * 8}" width="18" height="6" rx="1" ${at.includes(h) ? `class="${x.hits ? 'on' : 'on gd'}"` : ''}/>`).join('')}</svg></span>` }
  /** Numbers of a move as icons: damage, range, speed and so on. */
  function stats(m, all) {
    const x = R?.moves[m]; if (!x) return ''; if (m === 'scrap' && !all) return `<span class="stats">${stat('damage', x.dmg, 'damage')}${R.scrap_stamina ? stat('stamina', '+' + R.scrap_stamina, 'stamina when it lands') : ''}</span>`; const s = []; if (all && x.cost != null && m !== 'scrap') s.push(stat('stamina', x.cost, 'cost')); if (x.dmg) s.push(stat('damage', x.dmg, 'damage')); if (x.range) s.push(stat('range', x.range > 11 ? '∞' : x.range, 'range')); if (x.speed !== undefined) s.push(stat('speed', x.speed, 'speed')); if (x.hits || x.guards) s.push(heights(x)); if (all && x.push) s.push(stat('push', x.push, 'push')); if (x.stun) s.push(stat('stunned', '', 'knocks down')); if (!x.dmg && x.kind === 'guard') s.push(stat('shield', '', 'guard').replace('data-t="shield"', 'data-t="guard"')); if (m === 'scrap' && R.scrap_stamina) s.push(stat('stamina', '+' + R.scrap_stamina, 'stamina when it lands')); if (m === 'charge') s.push(stat('power', '+' + (R.power.charge || 1), 'power'), ...(R.version ? [] : [stat('stamina', '+3', 'stamina')])); if (m === 'nibble') s.push(stat('hp', '+' + (/heal (\d+)/.exec(x.text)?.[1] || ''), 'health')); if (m === 'fly') s.push(stat('air', '', 'flying')); if (m === 'dash') s.push(stat('distance', '−' + x.step, 'distance')); if (m === 'sidestep') s.push(stat('lane', '±1', 'lane')); if (x.uses && all) s.push(stat('uses', x.uses + '×', 'uses'))
    return `<span class="stats">${s.join('')}</span>`
  }
  const moveCard = m => ({ art: art(m === 'stunned' ? 'kneel' : m), kind: KIND[m], title: title(m), html: `${stats(m, true)}<p>${link(R?.moves[m]?.text || '', 'move:' + m)}</p>` })
  function explain(key, d, side) { // d: the dataset of the element that asked
    if (key.startsWith('move:')) { const m = key.slice(5); return m === 'stunned' ? explain('stunned', d, side) : moveCard(m === 'rest' || m === 'retreat' ? 'charge' : m) }
    if (key === 'start') { const c = moveCard('scrap'), [, , text] = G.start(R || NONE); return { ...c, title: 'START', html: `<p>${link(text, 'start')}</p><p class="two">${icon('damage')} <b>${R?.moves.scrap.dmg}</b> damage${R?.scrap_stamina ? `${icon('stamina')} <b>+${R.scrap_stamina}</b> if it lands` : ''}</p>` } }
    if (key === 'test') { const s = sentence(d.x, names(side)); return { icon: 'gate', title: 'Condition', html: `<div class="big">${cond(d.x)}</div><p>True when ${link(s, '')}.</p><p class="why">Filled icons are ${esc(names(side)[0])}, outlined icons are ${esc(names(side)[1])}. A plus means both must be true.</p>` } }
    const f = key.startsWith('f:') ? key.slice(2) : null, k = f ? FKEY(f) : key, g = G[k]; if (!g) return null; const [ic, name, text] = g(R || NONE), who = f && FIELD[f][1]
    return { icon: ic, who, title: who && k !== 'lead' ? `${names(side)[who === 'me' ? 0 : 1]}: ${name.toLowerCase()}` : name, html: `<p>${link(text, k)}</p>` }
  }
  return { ready, use, cond, stats, link, explain, moveCard, sentence, icon, chip, get data() { return R } }
}

/* ---------- rule cards ---------- */
/** Opens a card for anything with data-t, on hover, focus or tap. Cards stay while the pointer is on them, and open further cards.
    A click pins the card. Escape or a click elsewhere closes everything. */
export function tips(root, explain) {
  const open = []; let waiting = '', opener = 0, closer = 0, pinned = false, seq = 0
  const sig = el => [el.dataset.t, el.dataset.k, el.dataset.x, el.dataset.i, el.dataset.b, el.closest('[data-s]')?.dataset.s].join(), levelOf = el => { const t = el.closest('.tip'); return t ? +t.dataset.level + 1 : 0 }
  const cut = n => { while (open.length > n) { const o = open.pop(); o.tip.remove(); o.el.classList.remove('looked'); o.el.removeAttribute('aria-describedby') } if (!open.length) pinned = false }
  function show(el) {
    const n = levelOf(el); if (!el.isConnected || open[n]?.sig === sig(el)) return cut(n + 1); const side = el.closest('[data-s]')?.dataset.s || 'a', c = explain(el.dataset.t, el.dataset, side); if (!c) return; cut(n)
    const tip = document.createElement('div'); tip.className = 'tip'; tip.role = 'tooltip'; tip.id = 'tip' + ++seq; tip.dataset.level = n; tip.dataset.s = side
    tip.innerHTML = `<div class="th ${c.kind ? 'k-' + c.kind : ''}">${c.art ? `<span class="ta">${c.art}</span>` : `<span class="opd ${c.who || ''}">${icon(c.icon)}</span>`}<b>${esc(c.title)}</b><button class="bk" aria-label="${n ? 'Back' : 'Close'}">${n ? '‹' : '×'}</button></div><div class="tb">${c.html}</div>`
    const full = document.fullscreenElement; (full && full.contains(el) ? full : root).append(tip); el.setAttribute('aria-describedby', tip.id); el.classList.add('looked'); open.push({ el, tip, sig: sig(el) }); put(tip, el, n)
  }
  function put(tip, el, n) { // next to the element, or next to the card it opened from, so that both stay readable
    const a = el.getBoundingClientRect(), up = n ? open[n - 1].tip.getBoundingClientRect() : a
    const w = tip.offsetWidth, h = tip.offsetHeight, W = innerWidth, H = innerHeight, gap = 9, clamp = (v, m) => Math.max(6, Math.min(v, m - 6)), side = [[up.right + gap, a.top - 14], [up.left - w - gap, a.top - 14]], flat = [[a.left - 10, a.top - h - gap], [a.left - 10, a.bottom + gap]]
    const fits = ([x, y], i) => i === 0 ? x + w <= W - 6 : x >= 6, fitsV = ([, y], i) => i ? y + h <= H - 6 : y >= 6, wide = n > 0 || el.matches('.cd,.cond'); const s = side.find(fits), v = flat.find(fitsV), [x, y] = (wide ? s || v : v || s) || flat[1]; tip.style.left = clamp(x, W - w) + 'px'; tip.style.top = clamp(y, H - h) + 'px'
  }
  const later = (n, ms = 320) => { clearTimeout(closer); closer = setTimeout(() => cut(n), ms) }
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return; const el = e.target.closest?.('[data-t]'), tip = e.target.closest?.('.tip')
    if (el && waiting === sig(el)) return // a label that redraws itself under the pointer fires this again and again
    clearTimeout(opener); clearTimeout(closer); waiting = ''
    if (el) { const n = levelOf(el); if (pinned && !n) return; if (open[n]?.sig === sig(el)) return later(n + 1); later(n, 420); waiting = sig(el); opener = setTimeout(() => { clearTimeout(closer); waiting = ''; show(el) }, open.length ? 170 : 280) } else if (tip) later(+tip.dataset.level + 1, 420); else if (!pinned) later(0)
  })
  /* Fingers are wide. A tap beside something small counts for the nearest thing within reach, a tap outside an open card only closes it,
     holding a button explains it, and a card can be pulled down like any sheet. */
  const isPhone = () => document.body.classList.contains('phone'); let hold = 0, held = -1e6, pull = null
  const nearest = (x, y, from, reach) => { let best = null, d0 = reach; for (const el of from.querySelectorAll('[data-t],.tl')) { if (el.matches('.cs,.pipes,#spd') || !el.offsetParent && !el.closest('svg')) continue; const q = el.getBoundingClientRect(); if (!q.width || q.width > 260 || el.matches('.wd') && !el.textContent) continue; const d = Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom)); if (d < d0) { const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (top && (top === el || el.contains(top) || top.contains(el))) { d0 = d; best = el } } } return best }
  document.addEventListener('click', e => {
    if (!isPhone()) return; if (performance.now() - held < 700) { held = 0; e.preventDefault(); return e.stopImmediatePropagation() } const at = e.target, tip = at.closest?.('.tip'); if (!at.closest) return
    if (open.length && !tip) { e.preventDefault(); e.stopImmediatePropagation(); const el = at.closest('[data-t]:not(button)'); cut(0); if (el && !at.closest('canvas')) { show(at.closest('.pipes .cd[data-t]') || el); pinned = true } return } // never also pauses the fight
    if (at.closest('button,a,input,textarea,[data-t]')) return; const area = tip || at.closest('#stage,#log'); if (!area) return; const el = nearest(e.clientX, e.clientY, tip ? tip.querySelector('.tb') : area, at.closest('canvas') ? 7 : 20); if (!el) return
    e.preventDefault(); e.stopImmediatePropagation(); show(el); pinned = true
  }, true)
  document.addEventListener('pointerdown', e => {
    if (!isPhone() || !e.isPrimary) return; const b = e.target.closest?.('button[data-t],#spd'); clearTimeout(hold); if (b && !b.closest('.tip,#jump,#track')) hold = setTimeout(() => { held = performance.now() + 1e6; cut(0); show(b); pinned = true; navigator.vibrate?.(12) }, 480)
    const h = e.target.closest?.('.th'); if (h && !e.target.closest('.bk')) { pull = { tip: h.parentElement, y: e.clientY, d: 0 }; h.setPointerCapture(e.pointerId) }
  })
  document.addEventListener('pointermove', e => { if (pull) { pull.d = Math.max(0, e.clientY - pull.y); pull.tip.style.transform = `translateY(${pull.d}px)`; pull.tip.style.animation = 'none' } })
  const release = () => { clearTimeout(hold); if (held > performance.now()) held = performance.now(); if (pull) { const p = pull; pull = null; if (p.d > 70) cut(0); else p.tip.style.transform = '' } }; document.addEventListener('pointerup', release); document.addEventListener('pointercancel', () => { release(); held = 0 }); document.addEventListener('contextmenu', e => { if (isPhone() && e.target.closest?.('button,#stage')) e.preventDefault() })
  document.addEventListener('click', e => {
    const el = document.body.classList.contains('phone') && e.target.closest?.('.pipes .cd[data-t]') || e.target.closest?.('[data-t]'); waiting = ''; // fingers are wide: on a phone a tap means the whole card
     clearTimeout(opener); clearTimeout(closer); if (e.target.closest?.('.bk')) return cut(+e.target.closest('.tip').dataset.level); if (!el) { if (!e.target.closest?.('.tip')) cut(0); return }
    if (el.matches('button:not(.tl),a,input,textarea,select')) return cut(0); show(el); pinned = true
  })
  document.addEventListener('focusin', e => { const el = e.target.closest?.('[data-t]'); if (el && el === e.target && el.matches(':focus-visible')) show(el); else if (!el && !e.target.closest?.('.tip')) cut(0) })
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open.length) { const o = open[0].el; cut(0); if (document.activeElement?.closest?.('.tip')) o.focus?.() } })
  document.documentElement.addEventListener('pointerleave', () => pinned || later(0)); addEventListener('scroll', () => cut(0), { passive: true }); addEventListener('resize', () => cut(0)); document.addEventListener('fullscreenchange', () => cut(0))
  return { close: () => cut(0), get open() { return open.length } }
}
