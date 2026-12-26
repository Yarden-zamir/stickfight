// The choreographer. The engine decides what a beat does; this decides how it plays out in time.
// A beat becomes a score: a list of contacts, each with its own moment, limb, target, side and share of the damage.
// Bodies, numbers, health bars, sound and camera all follow the score, so nothing can happen before it is seen.
// Pure and seeded: the same beat always gives the same score.

import { isMelee, otherSeat as rivalOf } from '../../../engine/index.js'

/** Seconds of the fight's own clock in one unit of beat time. */
export const SPAN = 1.35
export const sec = seconds => seconds / SPAN

const START = 0.3 // the first contact
const BIG = 18 // damage that throws people
const LAND = 0.37 // flight time of a throw
/** Seconds until a body that was not thrown lies on the floor. */
export const floorTime = move => ({ fondue: 0.3, sweep: 0.16 })[move] ?? 0.38
const SPLAT = 5 // damage of the wall in matches with the first rules, where it is part of the blow
const SPEED = {
  jab: 5,
  sweep: 4,
  kick: 3,
  jump_kick: 3,
  grab: 2,
  cheese_throw: 2,
  uppercut: 1,
  scrap: 1,
  fondue: 0,
}
const KINDS = { hit: 'hit', blocked: 'block', parried: 'caught' }
const SEATS = ['a', 'b']

/** A small random source. The same key always gives the same numbers. */
export function dice(...key) {
  let h = 2166136261
  for (const c of key.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Whole numbers that add up exactly to n, close to the wanted shares, none of them zero. Small numbers use fewer shares. */
export function split(n, shares) {
  if (n <= 0) return [0]
  const used = shares.slice(-Math.min(shares.length, n))
  const sum = used.reduce((a, b) => a + b, 0)
  const parts = used.map(share => Math.max(1, Math.floor((n * share) / sum)))
  const last = parts.length - 1
  let left = n - parts.reduce((a, b) => a + b, 0)
  if (left > 0) parts[last] += left
  for (let i = last; left < 0; i = i ? i - 1 : last)
    if (parts[i] > 1) {
      parts[i]--
      left++
    }
  return parts
}

// limb, target, side of the head it comes from, share, seconds after the previous contact.
// The last blow of a flurry waits a moment: one, two, three ... four.
const L = 'h1'
const R = 'h2'
const H = 'head'
const B = 'chest'
const FLURRY = [
  [
    [L, H, 1, 2, 0],
    [R, B, -1, 2, 0.11],
    [L, H, 1, 2, 0.1],
    [R, H, -1, 4, 0.2],
  ],
  [
    [L, H, 1, 2, 0],
    [L, H, -1, 1, 0.09],
    [R, B, -1, 3, 0.12],
    [L, H, 1, 4, 0.19],
  ],
  [
    [R, B, -1, 2, 0],
    [L, B, 1, 2, 0.1],
    [R, H, -1, 2, 0.1],
    [L, H, 1, 1, 0.08],
    [R, H, -1, 4, 0.21],
  ],
  [
    [L, H, 1, 3, 0],
    [R, H, -1, 3, 0.13],
    [R, B, -1, 4, 0.22],
  ],
]
const ONE = {
  scrap: [[R, H, -1, 1, 0]],
  kick: [['f1', B, 1, 1, 0]],
  jump_kick: [['f1', H, 1, 1, 0]],
  uppercut: [[L, H, 0, 1, 0]],
  sweep: [['f1', 'f1', 1, 1, 0]],
  grab: [[L, B, 0, 3, 0]],
  cheese_throw: [
    [L, B, 1, 3, 0],
    [R, H, -1, 3, 0.1],
    [L, B, -1, 4, 0.13],
  ],
  fondue: [
    [L, B, 0, 1, 0],
    [L, B, 1, 1, 0.13],
    [L, B, -1, 1, 0.13],
    [L, B, 1, 1, 0.13],
    [L, B, 0, 5, 0.16],
  ],
}

/**
 * beat: what the engine decided.
 * list: the contacts in order. at: when each fighter first strikes. first: who does. both: a trade of blows.
 * last: the last contact. end: when the beat is over.
 */
export function compose(beat, seed) {
  const roll = dice(seed)
  const attacks = seat => beat[seat].move in SPEED
  const both = SEATS.every(seat => beat[seat].result === 'hit' && attacks(seat))
  const beams = SEATS.every(seat => beat[seat].move === 'fondue')
  const late = SEATS.find(seat => beat[seat].calc?.by?.late)
  const order = strikers(beat, { late, trade: both && !beams, roll })
  const list = []
  const at = {}
  let free = 0 // when the first striker of a trade is done

  for (const by of order) {
    const event = beat[by]
    if (!attacks(by)) continue
    const start = firstContact(event, roll)
    const answers = both && (late || !beams) && by === order[1]
    at[by] = answers ? Math.max(start, free + sec(event.move === 'uppercut' ? 0.16 : 0.2)) : start
    if (event.result === 'stuffed') at[by] = Infinity
    else
      free = addAttack(list, {
        beat,
        by,
        start: at[by],
        soft: by === late,
        roll,
      })
  }
  for (const seat of SEATS) if (beat[seat].result === 'parry') addCounter(list, beat, seat, at)
  for (const seat of SEATS) if (beat[seat].boo) addCheese(list, beat[seat].boo, seat)

  list.sort((x, y) => x.t - y.t)
  for (const seat of SEATS) {
    const final = list.findLast(contact => contact.to === seat && contact.n > 0)
    if (final) final.ends = true
  }
  if (both && order[1]) giveWay(list, beat, order[1])
  const last = Math.max(START, ...list.map(contact => contact.t))
  return {
    list,
    at,
    first: order[0],
    both: both && !beams,
    last,
    end: endOf(list, last, beat),
  }
}

/** Who strikes first when both land? The faster attack. The slower one takes it on the chin and answers. */
function strikers(beat, { late, trade, roll }) {
  if (late) return [rivalOf(late), late]
  if (!trade) return SEATS
  return [...SEATS].sort((x, y) => SPEED[beat[y].move] - SPEED[beat[x].move] || (roll() < 0.5 ? -1 : 1))
}

function firstContact({ move }, roll) {
  if (move === 'fondue') return 0.6
  return START + (move === 'cheese_throw' ? 0.06 : 0) + (roll() - 0.5) * 0.03
}

/** Adds every contact of one attack and returns the time of its last blow. soft: a late blow does not throw anybody. */
function addAttack(list, { beat, by, start, soft, roll }) {
  const { move, result, dmg } = beat[by]
  const to = rivalOf(by)
  const hits = result === 'hit'
  const wall = beat[to].splat && hits ? SPLAT : 0
  const total = hits || result === 'blocked' ? dmg - wall : 0
  const plan = move === 'jab' ? FLURRY[Math.floor(roll() * FLURRY.length)] : ONE[move]
  const slam = move === 'grab' && hits && !soft
  const shares = plan.map(([, , , share]) => share).concat(slam ? [7] : [])
  const parts = total > 0 ? split(total, shares) : []
  let blows = plan
  if (result === 'parried' && (isMelee(move) || move === 'fondue')) blows = plan.slice(0, 1)
  else if (parts.length) blows = plan.slice(Math.min(shares.length - parts.length, plan.length - 1))
  const throws = hits && !soft && ((dmg >= BIG && move !== 'fondue') || move === 'grab' || !!beat[to].splat)
  const tempo = 0.92 + roll() * 0.16
  const common = { by, to, move }
  let t = start

  blows.forEach(([limb, part, side, , gap], i) => {
    const last = i === blows.length - 1
    if (i) t += sec(gap * tempo)
    const kind = KINDS[result] ?? 'miss'
    list.push({
      ...common,
      t,
      limb,
      part,
      side,
      i,
      of: blows.length,
      last,
      kind,
      n: parts[i] ?? 0,
      total,
      launch: throws && last,
    })
  })
  if (slam) {
    const n = parts.length > 1 ? parts.at(-1) : 0
    list.push({
      ...common,
      t: t + LAND,
      kind: 'slam',
      n,
      total,
      i: 1,
      of: 2,
      last: true,
    })
  }
  if (wall) list.push(splat(common, t + (move === 'grab' ? 0.3 : 0.24)))
  return t
}

/**
 * In a trade the second striker is hit first, and still strikes. What throws or fells them only shows once their own
 * blow is done: a contact of its own, the drop. The floor or the wall that belongs to the throw waits for it.
 */
function giveWay(list, beat, seat) {
  const answered = Math.max(...list.filter(contact => contact.by === seat && contact.limb).map(contact => contact.t))
  const falls = beat[seat].stunned || beat[seat].hp <= 0
  const cause = list.findLast(contact => contact.to === seat && contact.limb && (contact.launch || falls))
  if (!cause || cause.t >= answered) return
  const t = answered + sec(0.1)
  const { launch } = cause
  cause.launch = false
  list.push({ ...cause, t, kind: 'drop', move: cause.move === 'grab' ? 'kick' : cause.move, limb: null, n: 0, launch })
  for (const contact of list) {
    if (contact.to !== seat || contact.t > t + LAND) continue
    if (contact.kind === 'slam') contact.t = t + LAND
    if (contact.kind === 'wall') contact.t = t + 0.24
  }
  list.sort((x, y) => x.t - y.t)
}

const splat = (common, t) => ({
  ...common,
  t,
  kind: 'wall',
  n: SPLAT,
  total: SPLAT,
  i: 0,
  of: 1,
  last: true,
})

/** A counter answers the first contact of the attack it caught. */
function addCounter(list, beat, by, at) {
  const to = rivalOf(by)
  const t = (at[to] ?? START) + sec({ cheese_throw: 0.34, fondue: 0.42 }[beat[to].move] ?? 0.17)
  const n = beat[by].dmg - (beat[to].splat ? SPLAT : 0)
  const common = { by, to, move: 'parry' }
  const blow = { limb: R, part: H, side: -1, i: 0, of: 1, last: true }
  list.push({
    ...common,
    ...blow,
    t,
    kind: 'hit',
    n,
    total: n,
    launch: false,
    counter: true,
  })
  if (beat[to].splat) list.push(splat(common, t + 0.1))
}

/** When a beam is over. One that was caught lasts until it has come back. */
export const beamEnds = ({ blows, pains, hitTime }) =>
  (pains.find(pain => pain.counter)?.t ?? blows.at(-1)?.t ?? hitTime) + 0.1

/** Cheese from the crowd comes after all blows. */
function addCheese(list, boo, to) {
  const t = Math.max(START + 0.04, ...list.map(contact => contact.t)) + 0.06
  split(boo, [1, 1, 2]).forEach((n, i, all) => {
    const [part, side] = i % 2 ? [B, 1] : [H, -1]
    const last = i === all.length - 1
    list.push({
      t: t + i * 0.075,
      by: 'crowd',
      to,
      move: 'boo',
      part,
      side,
      kind: 'boo',
      n,
      total: boo,
      i,
      of: all.length,
      last,
    })
  })
}

/** A beat leaves time to see its last blow, a throw until it lands, and the cheese until it drips. */
function endOf(list, last, beat) {
  if (!list.length) return 0.52
  const heavy = list.some(contact => contact.last && contact.total >= BIG)
  const landing = list.filter(contact => contact.launch).map(contact => contact.t + LAND + 0.1)
  const cheese = list.some(contact => contact.kind === 'boo') ? last + 0.24 : 0
  const falls = SEATS.filter(seat => beat[seat].hp <= 0 || beat[seat].stunned)
    .map(seat => list.findLast(contact => contact.to === seat && (contact.ends || contact.kind === 'drop')))
    .filter(contact => contact && !contact.launch)
    .map(contact => contact.t + sec(floorTime(contact.move)) + 0.1)
  return Math.max(last + (heavy ? 0.24 : 0.17), cheese, ...landing, ...falls)
}
