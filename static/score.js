// The choreographer. The engine decides what a beat does; this decides how it plays out in time.
// A beat becomes a score: a list of contacts, each with its own moment, limb, target, side and share of the damage.
// Bodies, numbers, health bars, sound and camera all follow the score, so nothing can happen before it is seen.
// Pure and seeded: the same beat always gives the same score.
export const SPAN = 1.35                              // seconds of the fight's own clock in one unit of beat time
export const sec = x => x / SPAN
const START = .3, BIG = 18, LAND = .37                // first contact, a blow that throws people, flight time of a throw
const SPEED = { jab: 5, sweep: 4, kick: 3, jump_kick: 3, grab: 2, cheese_throw: 2, uppercut: 1, scrap: 1, fondue: 0 }
export const ATTACKS = Object.keys(SPEED), MELEE = ['scrap', 'jab', 'kick', 'jump_kick', 'uppercut', 'sweep', 'grab']
export function dice(...key) { // a small seeded random source
  let h = 2166136261; for (const c of key.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
/** Whole numbers that add up exactly to n, close to the wanted shares, none of them zero unless n is too small. */
export function split(n, shares) {
  const k = Math.min(shares.length, Math.max(1, n)), use = shares.slice(shares.length - k), sum = use.reduce((a, b) => a + b, 0), out = use.map(s => Math.max(1, Math.floor(n * s / sum))); let left = n - out.reduce((a, b) => a + b, 0)
  for (let i = k - 1; left > 0; left--) out[i]++; for (let i = k - 1; left < 0; i = (i + k - 1) % k) if (out[i] > 1) { out[i]--; left++ } return n > 0 ? out : [0]
}
// limb, target, side of the head it comes from, share, seconds after the previous contact. The last blow of a flurry waits a moment: one, two, three ... four.
const L = 'h1', R = 'h2', H = 'head', B = 'chest', FLURRY = [
  [[L, H, 1, 2, 0], [R, B, -1, 2, .11], [L, H, 1, 2, .1], [R, H, -1, 4, .2]],
  [[L, H, 1, 2, 0], [L, H, -1, 1, .09], [R, B, -1, 3, .12], [L, H, 1, 4, .19]],
  [[R, B, -1, 2, 0], [L, B, 1, 2, .1], [R, H, -1, 2, .1], [L, H, 1, 1, .08], [R, H, -1, 4, .21]],
  [[L, H, 1, 3, 0], [R, H, -1, 3, .13], [R, B, -1, 4, .22]]]
const ONE = { scrap: [[R, H, -1, 1, 0]], kick: [['f1', B, 1, 1, 0]], jump_kick: [['f1', H, 1, 1, 0]], uppercut: [[L, H, 0, 1, 0]], sweep: [['f1', 'f1', 1, 1, 0]], grab: [[L, B, 0, 3, 0]],
  cheese_throw: [[L, B, 1, 3, 0], [R, H, -1, 3, .1], [L, B, -1, 4, .13]], fondue: [[L, B, 0, 1, 0], [L, B, 1, 1, .13], [L, B, -1, 1, .13], [L, B, 1, 1, .13], [L, B, 0, 5, .16]] }

/** b: the beat, p: the beat before. Gives contacts in order, when each fighter first strikes, and when the beat is over. */
export function compose(b, p, seed) {
  const roll = dice(seed), S = ['a', 'b'], other = s => s === 'a' ? 'b' : 'a', list = [], at = {}, meta = {}
  const lands = s => ['hit', 'blocked', 'parried'].includes(b[s].result), attacks = s => ATTACKS.includes(b[s].move)
  const start = s => b[s].move === 'fondue' ? .6 : START + (b[s].move === 'cheese_throw' ? .06 : 0) + (roll() - .5) * .03
  // Who strikes first when both land? The faster attack. The slower one takes it on the chin and answers.
  const both = S.every(s => b[s].result === 'hit' && attacks(s)), beams = S.every(s => b[s].move === 'fondue'), late = S.find(s => b[s].calc?.by?.late), order = late ? [other(late), late] : both && !beams ? [...S].sort((x, y) => SPEED[b[y].move] - SPEED[b[x].move] || (roll() < .5 ? -1 : 1)) : S
  let free = 0; for (const s of order) {
    const e = b[s], o = other(s), v = b[o]; if (!attacks(s)) continue; at[s] = both && (late || !beams) && s === order[1] ? Math.max(start(s), free + sec(e.move === 'uppercut' ? .16 : .2)) : start(s)
    if (e.result === 'stuffed') { at[s] = Infinity; continue }
    const wall = v.splat && e.result === 'hit' ? 5 : 0, total = e.result === 'hit' || e.result === 'blocked' ? e.dmg - wall : 0, plan = e.move === 'jab' ? FLURRY[Math.floor(roll() * FLURRY.length)] : ONE[e.move], slam = e.move === 'grab' && e.result === 'hit' && s !== late
    const shares = plan.map(q => q[3]).concat(slam ? [7] : []), n = total > 0 ? split(total, shares) : null, skip = n ? shares.length - n.length : 0, blows = e.result === 'parried' && MELEE.includes(e.move) ? plan.slice(0, 1) : n ? plan.slice(Math.min(skip, plan.length - 1)) : plan
    const launch = e.result === 'hit' && s !== late && (e.dmg >= BIG && e.move !== 'fondue' || e.move === 'grab' || !!v.splat); let time = at[s]; const tempo = .92 + roll() * .16
    blows.forEach(([limb, part, side, , gap], i) => {
      if (i) time += sec(gap * tempo); const last = i === blows.length - 1
      list.push({ t: time, by: s, to: o, move: e.move, limb, part, side, i, of: blows.length, last, kind: e.result === 'hit' ? 'hit' : e.result === 'blocked' ? 'block' : e.result === 'parried' ? 'caught' : 'miss', n: n ? n[i] ?? 0 : 0, total: n ? total : 0, launch: launch && last })
    })
    if (slam) list.push({ t: time + LAND, by: s, to: o, move: 'grab', kind: 'slam', n: n.length > 1 ? n.at(-1) : 0, total, i: 1, of: 2, last: true }), list.at(-1).n || (list.at(-1).n = 0)
    if (wall) list.push({ t: time + (e.move === 'grab' ? .3 : .24), by: s, to: o, move: e.move, kind: 'wall', n: wall, total: wall, i: 0, of: 1, last: true })
    free = time
  }
  for (const s of S) if (b[s].result === 'parry') { const o = other(s), t = (at[o] ?? START) + sec(b[o].move === 'cheese_throw' ? .34 : .17), wall = b[o].splat ? 5 : 0; list.push({ t, by: s, to: o, move: 'parry', limb: R, part: H, side: -1, i: 0, of: 1, last: true, kind: 'hit', n: b[s].dmg - wall, total: b[s].dmg - wall, launch: false, counter: true }); if (wall) list.push({ t: t + .1, by: s, to: o, move: 'parry', kind: 'wall', n: wall, total: wall, i: 0, of: 1, last: true }) }
  for (const s of S) if (b[s].boo) { const t = Math.max(START + .04, ...list.map(c => c.t)) + .06; split(b[s].boo, [1, 1, 2]).forEach((n, i, all) => list.push({ t: t + i * .075, by: 'crowd', to: s, move: 'boo', part: i % 2 ? B : H, side: i % 2 ? 1 : -1, kind: 'boo', n, total: b[s].boo, i, of: all.length, last: i === all.length - 1 })) }
  list.sort((x, y) => x.t - y.t); for (const s of S) { const mine = list.filter(c => c.to === s && c.n > 0); if (mine.length) mine.at(-1).ends = true }
  const lastT = Math.max(START, ...list.map(c => c.t)), flying = Math.max(0, ...list.filter(c => c.launch).map(c => c.t + LAND + .1)), quiet = !list.length
  return { list, at, first: order[0], both: both && !beams, last: lastT, end: Math.max(quiet ? .52 : lastT + (list.some(c => c.last && c.total >= BIG) ? .24 : .17), flying, list.some(c => c.kind === 'boo') ? lastT + .24 : 0) }
}
