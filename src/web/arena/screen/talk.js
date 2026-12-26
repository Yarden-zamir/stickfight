import { title } from '../../rulebook/index.js'
import { dice } from '../fight/score.js'
import { jointAt } from '../fighters/skeleton.js'
import { $, boxesIn, keep } from '../lib/dom.js'
import { V3, clamp } from '../lib/math.js'
import { SIDES } from '../lib/ring.js'
import { choose, remarks } from './remarks.js'

export function createTalk({ stage, stageEl, fighters, show, texts, sound, moods }) {
  const { camera, crowd, maps } = stage
  const { shortName } = texts
  const { crowdMood } = moods

  // Scratch values, so that a frame allocates little
  const screenPoint = V3()

  /** Notes a line as used, here and for the next matches. The oldest ones may come back after 500 others. */
  const remember = c => {
    said.add(c.id)
    said.add('#' + c.key)
    heard.delete(c.id)
    heard.add(c.id)
    while (heard.size > 500) heard.delete(heard.values().next().value)
    keep('heard', [...heard].join('\n'))
  }

  let squeaks = []
  let quiet = 0
  const said = new Set()
  const heard = new Set((keep('heard') || '').split('\n').filter(Boolean))
  let saidIn = '' // no line twice in a match, and earlier matches count too
  const seatOnScreen = q => screenPoint.set(q.x, (q.top ?? q.y) + 1.05, q.z).project(camera)

  /** The part of the screen a fighter covers. */
  const fighterOutline = fighter => {
    const p = (fighter.joints.head ? ['head', 'h1', 'h2', 'k1', 'k2', 'f1', 'f2'] : []).map(k =>
      jointAt(fighter, k).project(camera),
    )
    return p.length
      ? { l: Math.min(...p.map(q => q.x)) - 0.03, r: Math.max(...p.map(q => q.x)) + 0.03, t: p[0].y + 0.24 }
      : { l: 9, r: 9, t: 9 }
  }

  /** What a bubble may not cover, in the same measure as a fighter: from -1 to 1. t and b are their top and bottom edge. */
  function signsInWay() {
    const W = stageEl.clientWidth
    const H = stageEl.clientHeight
    return boxesIn(stageEl, '.cs .next, .cs .play > *, .cs .hand, .say, #msg > *, #count.go > *, #deal > *, .mv').map(
      ({ x, y, w, h }) => ({
        l: ((x - w / 2) / W) * 2 - 1,
        r: ((x + w / 2) / W) * 2 - 1,
        t: 1 - ((y - h / 2) / H) * 2,
        b: 1 - ((y + h / 2) / H) * 2,
      }),
    )
  }
  /** A bubble stands on the point x, y and is wide by two times half. */
  const covers = (sign, x, y, half, height) =>
    x + half > sign.l && x - half < sign.r && y < sign.t && y + height > sign.b

  /** A mouse whose bubble covers nobody: inside the picture, away from both fighters, the bars and the cards. */
  function freeSeat(side, u) {
    const W = stageEl.clientWidth
    const H = stageEl.clientHeight
    const bodies = SIDES.map(s => fighterOutline(fighters[s]))
    const near = [Math.min(210, W * 0.4) / W, (60 / H) * 2]
    const solid = signsInWay()
    const used = squeaks.map(q => {
      const p = seatOnScreen(q.seat)
      return [p.x, p.y]
    })
    const roof = 1 - (($('hud').offsetHeight + 46) / H) * 2
    const free = crowd.seats.filter(q => {
      if (!q.on || (side && q.team !== side)) return false
      const p = seatOnScreen(q)
      const x = p.x
      const y = p.y
      return (
        p.z < 1 &&
        Math.abs(x) < (y < 0.1 ? 0.5 : 0.82) &&
        y < roof &&
        y > -0.35 &&
        bodies.every(h => x + near[0] < h.l || x - near[0] > h.r || y - 0.02 > h.t) &&
        !solid.some(sign => covers(sign, x, y, near[0], near[1])) &&
        used.every(h => Math.abs(h[0] - x) > near[0] * 2.1 || Math.abs(h[1] - y) > near[1] * 1.7)
      )
    })
    return free.length ? free[Math.floor(u * free.length)] : side ? freeSeat(null, u) : null
  }

  function shout(text, side, u, life = 1.7) {
    let seat = freeSeat(side, u)
    let top = false
    if (!seat) {
      if (stageEl.clientWidth > 700 || show.phase === 'intro') return false // the fighters speak there before a round
      // A phone has no free spot beside the fighters: then it comes from above their heads.
      seat = crowd.seats.filter(q => q.on).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[Math.floor(u * 4)]
      top = true
    }
    if (stageEl.clientWidth <= 700) {
      squeaks.forEach(q => q.el.remove())
      squeaks = []
    }
    const el = document.createElement('div')
    el.className = 'squeak'
    el.textContent = text
    $('pops').before(el)
    seat.talk = 0.7
    squeaks.push({ el, seat, side, u, top, l: life * Math.max(1, show.speed), life: life * Math.max(1, show.speed) })
    return true
  }

  const hushCrowd = () => {
    squeaks.forEach(q => q.el.remove())
    squeaks = []
    quiet = 0
  }

  /** Picks what is worth shouting about after beat i. Big moments always, small ones now and then, never two beats of small talk in a row. */
  function commentOn(index) {
    const round = show.round
    const u = dice(show.match.match, show.roundIndex, index, 'talk')
    const small = stageEl.clientWidth <= 700
    const n = { a: shortName('a'), b: shortName('b') }
    quiet--
    if (sound.hush || show.preview) return
    if (saidIn !== show.match.match) {
      saidIn = show.match.match
      said.clear()
    }
    const topics = remarks({
      rounds: show.match.rounds,
      ri: show.roundIndex,
      i: index,
      n,
      move: m => title(m),
      mood: { a: crowdMood(round, index, 'a'), b: crowdMood(round, index, 'b') },
      scene: show.sceneIndex(),
      passing: maps.all[show.sceneIndex()]?.alive.now,
    })
    const best = choose(topics, u, said, heard, n)
    if (!best) return
    const loud = best.w >= 0.88
    if (small && (!loud || quiet > 0)) return
    if (!loud && (quiet > 0 || u() > best.w + 0.2)) return
    squeaks.forEach(q => (q.l = Math.min(q.l, 0.12)))
    if (!shout(best.text, best.side, u())) return
    quiet = 2
    remember(best)
    if (best.reply) return show.after(0.5, () => shout(best.reply, null, u(), 1.4))
    if (loud && !small && u() < 0.5) {
      const next = choose(
        topics.filter(t => t.key !== best.key && t.w >= 0.88),
        u,
        said,
        heard,
        n,
      )
      if (next) {
        remember(next)
        show.after(0.3, () => shout(next.text, next.side, u()))
      }
    }
  }

  function ageSqueaks(dt) {
    for (const q of squeaks) q.l -= dt
    squeaks = squeaks.filter(q => q.l > 0 || q.el.remove())
  }

  /** Keeps every bubble over its mouse. One that would cover a fighter or leaves the picture moves once, then goes. */
  function placeSqueaks() {
    const W = stageEl.clientWidth
    const H = stageEl.clientHeight
    const film = stageEl.classList.contains('film')
    const bar = $('hud').offsetHeight || 0
    const solid = squeaks.length ? signsInWay() : []
    for (const q of squeaks) {
      const age = q.life - q.l
      const shown = film ? 0 : clamp(Math.min(age / 0.05, q.l / 0.12))
      if (q.top) {
        q.el.style.opacity = shown
        q.el.style.setProperty('--tail', '0px')
        q.el.style.transform = `translate(${W / 2}px,${bar + 4}px) translate(-50%,0)`
        continue
      }
      const p = seatOnScreen(q.seat)
      const { x: nx, y: ny } = p
      const w = q.el.offsetWidth / 2 + 6
      const x = (nx * 0.5 + 0.5) * W
      const y = (-ny * 0.5 + 0.5) * H
      const hides = SIDES.some(side => {
        const o = fighterOutline(fighters[side])
        const e = (w / W) * 2
        return nx + e > o.l && nx - e < o.r && ny < o.t && ny + 0.3 > -0.9
      })
      const covered = solid.some(sign =>
        covers(
          sign,
          nx,
          Math.min(ny, 1 - ((q.el.offsetHeight + bar + 6) / H) * 2),
          (w / W) * 2,
          ((q.el.offsetHeight + 6) / H) * 2,
        ),
      )
      const off = p.z > 1 || x < -20 || x > W + 20 || p.y > 0.8 || p.y < -0.6 || hides || covered
      if (off) {
        const free = age < 0.12 && !q.moved ? otherSeat(q) : null
        if (free) q.seat = free
        else q.l = Math.min(q.l, 0.1)
      }
      const cx = clamp(x, w, Math.max(w, W - w))
      q.el.style.opacity = off ? 0 : clamp(Math.min(shown, q.l / 0.12))
      q.el.style.setProperty('--tail', clamp(x - cx, 14 - w, w - 14) + 'px')
      q.el.style.transform = `translate(${cx}px,${Math.max(y, q.el.offsetHeight + bar + 6)}px) translate(-50%,-100%) scale(${0.6 + 0.4 * clamp(age / 0.07)})`
    }
  }

  /** Another seat for a bubble that is in the way. Its own place does not count as taken. */
  function otherSeat(q) {
    q.moved = true
    squeaks = squeaks.filter(z => z !== q)
    const free = freeSeat(q.side, q.u)
    squeaks.push(q)
    return free
  }

  /** Room taken by a bubble at the top edge, as on phones. */
  function topSqueak() {
    const q = squeaks.find(q => q.top)
    return q ? q.el.offsetHeight + 10 : 0
  }

  return { hushCrowd, commentOn, placeSqueaks, topSqueak, ageSqueaks }
}
