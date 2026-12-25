import { title } from '../../rules.js'
import { esc } from '../lib/dom.js'
import { SIDES, otherSide } from '../lib/ring.js'

export function createTexts({ fighters, cards, show, moods }) {
  const { rulebook } = cards
  const { crowdMood } = moods

  const moveName = m => `<span class="tm" data-t="move:${m}">${title(m)}</span>`

  const shortName = side =>
    fighters[side].name.length > 18 ? fighters[side].name.slice(0, 17) + '…' : fighters[side].name

  const nameTag = side => `<b class="${side}">${esc(shortName(side))}</b>`

  /** Damage that explains itself when somebody asks. */
  const damageTag = (index, side, damage) =>
    damage ? ` <em class="dm" data-t="dmg" data-b="${index}" data-x="${side}">−${damage}</em>` : ''

  const booTag = (index, side, damage) =>
    ` <em class="dm" data-t="dmg" data-b="${index}" data-x="${side}" data-k="boo">−${damage}</em>`

  /** Why an attack reached nobody. */
  function whyMissed(beat, before, side) {
    const foe = otherSide(side)
    const event = beat[side]
    const reply = beat[foe]
    const rules = rulebook.data?.moves
    const jumps = reply.move === 'jump_kick' && (rules?.jump_kick.body || show.match.rules !== 3)
    const staysUp = before?.[foe].air && !reply.dive && reply.move !== 'stunned'
    const apart = (a, b) => Math.abs(a - b)
    if (reply.result === 'slipped') return 'circled away'
    if (apart(event.z || 0, reply.z || 0) > (event.move === 'kick' ? 1 : 0)) return 'wrong lane'
    if (apart(event.at ?? event.x, reply.at ?? reply.x) > (rules?.[event.move]?.range ?? 2)) return 'too far away'
    return reply.move === 'fly' || jumps || staysUp ? 'too low, rival in the air' : 'too far away'
  }

  /** How a hit came through, seen from the striker. */
  function howItLanded(event, reply, rival) {
    const guards = ['block', 'parry'].includes(reply.move)
    if (event.flank && guards) return ` goes around ${rival}'s guard`
    if (event.move !== 'grab' && reply.move === 'parry') return ` goes under ${rival}'s guard`
    if (event.flank) return ' lands from the side'
    if (event.dive) return ' dives in and lands'
    if (event.move === 'grab' && guards) return ' breaks the guard'
    if (reply.move === 'charge' || reply.move === 'rest') return ` punishes ${rival}'s power-up`
    if (reply.result === 'stuffed') return ` beats ${rival}'s ${title(reply.move)}`
    if (event.calc?.by?.late) return ' lands second'
    if (reply.calc?.by?.late) return ' lands first'
    return reply.result === 'hit' ? ' trades blows' : ' lands'
  }

  /** What one fighter did, in one line, or nothing worth telling. */
  function tellMove(beat, side) {
    const event = beat[side]
    const reply = beat[otherSide(side)]
    const me = nameTag(side)
    const rival = nameTag(otherSide(side))
    const move = moveName(event.move)
    const damage = damageTag(show.beatIndex, side, event.dmg)
    switch (event.result) {
      case 'hit':
        return `${me} ${move}${howItLanded(event, reply, rival)}${reply.splat ? ' into the wall' : ''}${damage}`
      case 'blocked':
        return `${rival} shields against ${me}'s ${move}${damage}`
      case 'parry':
        return `${me} counters ${rival}'s ${title(reply.move)}${damage}`
      case 'dodged':
        return `${rival} vanishes from ${me}'s ${move}`
      case 'whiff':
        return `${me} ${move} misses: ${whyMissed(beat, show.round.beats[show.beatIndex - 1], side)}`
      case 'healed':
        return `${me} eats magic cheese <em class="g">+${event.hp - fighters[side].hp}</em>`
      case 'interrupted':
        return `${me}'s snack is ruined`
    }
    if ((event.move === 'charge' || event.move === 'rest') && !reply.dmg) return `${me} powers up`
    return event.move === 'fly' && event.air ? `${me} takes to the sky` : null
  }

  /** The caption under a beat: at most three lines. */
  function tellBeat(beat) {
    const lines = SIDES.flatMap(side => {
      const { boo, limit } = beat[side]
      const me = nameTag(side)
      const warned = !boo && crowdMood(show.round, show.beatIndex, side).level === 3
      return [
        tellMove(beat, side),
        boo && `The crowd pelts ${me} for stalling${booTag(show.beatIndex, side, boo)}`,
        warned && `Last warning for ${me}: attack!`,
        limit && `${me} breaks the limit!`,
      ].filter(Boolean)
    })
    if (lines.length) return lines.slice(0, 3)
    return [SIDES.map(side => `${nameTag(side)} ${title(beat[side].move)}`).join(' · ')]
  }

  return { damageTag, shortName, moveName, whyMissed, booTag, tellBeat }
}
