import { V3, lerp } from '../lib/math.js'
import { GOLD } from '../lib/ring.js'

const HEAVY = ['KABOOM!', 'GOUDA HIT!', 'CRUSHING!', 'FETA-LITY!', 'WHAM!', 'OBLITERATED!', 'BRIE-TAL!', 'MASSIVE!']
const BOOS = ['BOO!', 'SPLAT!', 'BOO!']
const GUARDED = '#bfe6ff'
const TRICK = '#9ff'

/** The numbers and words that fly up from a blow. */
export function createWords({ show, fighters, sound, flashes, pops, texts }) {
  const { pop } = pops

  /** Small numbers per hit, which stay in a fan, and one total at the end. */
  function popNumbers(blow, victim, top) {
    const { kind, n, i, of, last, total } = blow
    const over = height => V3(top.x, top.y + height, top.z)
    const pick = show.beatIndex + show.roundIndex
    const color = { block: GUARDED, boo: GOLD }[kind]
    const small = (of > 1 || kind === 'slam') && !last
    if (small) pop('−' + n, over(-0.5).setX(top.x + ((i % 3) - 1) * 0.75), 'dmg', color ?? '#fff', 26, 0.55)
    else pop('−' + n, over(0), 'dmg', color ?? '#fff', 34 + Math.min(40, n))
    if (!last) return
    if (of > 1 && kind !== 'boo' && kind !== 'slam')
      pop(`${of} HITS · ${total}`, over(1), 'word', color ?? GOLD, 34, 1.1)
    if (kind === 'boo') pop(BOOS[pick % BOOS.length], over(1), 'word', GOLD, 44, 1.1)
    if (kind !== 'hit') return
    if (total >= 18) pop(HEAVY[(pick + total) % HEAVY.length], over(1.7), 'word', GOLD, 54, 1.2)
    const { event } = fighters[blow.by]
    if (!event) return
    if (!event.flank && event.move !== 'grab' && victim.event?.move === 'parry')
      pop('UNDER THE GUARD!', over(2.4), 'word', TRICK, 32)
    if (event.flank) pop('FLANKED', over(2.4), 'word', TRICK, 32)
    if (event.dive) pop('DIVE!', over(2.4), 'word', TRICK, 32)
  }

  function popMiss(blow, striker, victim, top) {
    const dodged = striker.event.result === 'dodged'
    if (dodged || victim.event.result === 'slipped') {
      pop(dodged ? 'VANISHED!' : 'SLIPPED!', top, '', '#bfffd5', 30)
      return sound.play('vanish')
    }
    const why = texts.whyMissed(show.beat, show.round.beats[show.beatIndex - 1], blow.by)
    const over = V3(striker.pos.x, striker.pos.y + 3.6, striker.pos.z)
    if (!why.startsWith('too low')) return pop('miss', over, '', '#ffffffb0', 22)
    pop('TOO LOW!', over, '', '#ffd23f', 30)
    const height = striker.event.move === 'sweep' ? 0.35 : 1.7
    for (const more of [0, 0.12]) {
      const at = V3(lerp(striker.pos.x, victim.pos.x, 0.7), height + more, victim.pos.z)
      flashes.ring(at, striker.color, 2.4, { level: true, life: 0.6 })
    }
  }

  return { popNumbers, popMiss }
}
