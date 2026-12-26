import { $, message } from '../lib/dom.js'
import { V3 } from '../lib/math.js'
import { GOLD, POWER_UPS, SIDES, calm, otherSide } from '../lib/ring.js'

/** After the last contact: what the beat leaves behind. From here on the beat may be told. */
export function createAftermath({
  show,
  feel,
  fighters,
  sound,
  stage,
  sparkles,
  flashes,
  rubble,
  pops,
  cards,
  texts,
  moods,
  talk,
}) {
  const { burst } = sparkles
  const { orb, ring } = flashes
  const { debris, crater } = rubble
  const { pop } = pops
  const { rulebook } = cards

  function finishBeat() {
    const { beat } = show
    show.told = true
    show.watched[show.roundIndex] = Math.max(show.watched[show.roundIndex] ?? -1, show.beatIndex)
    $('count').className = ''
    show.tell(texts.tellBeat(beat))
    moods.updateMoods(show.beatIndex)
    const anger = Math.max(fighters.a.mood.level, fighters.b.mood.level)
    if (anger > 1 && !SIDES.some(side => beat[side].boo)) sound.play('grumble', { h: anger / 3 })
    talk.commentOn(show.beatIndex)
    for (const side of SIDES) settle(side, beat[side], beat[otherSide(side)])
    if (show.lastBlow) knockout(fighters[otherSide(show.round.winner)])
    if (calm) feel.shake = feel.flash = feel.negative = feel.punch = feel.speedLines = 0
  }

  /** What a fighter has after this beat, with a word for everything that is new. */
  function settle(side, event, reply) {
    const fighter = fighters[side]
    const { move, result } = event
    const { pos, color } = fighter
    const above = height => V3(pos.x, pos.y + height, pos.z)
    const powerBefore = fighter.power
    if (result === 'stuffed') pop(side, 'STUFFED', above(4.2), '', '#ff9f1c', 30)
    if (result === 'interrupted') pop(side, 'SNACK RUINED', above(4.6), '', '#ff4d6d', 28)
    if (event.bonus) pop(side, event.bonus.word, above(4.4), 'word', '#3fd0ff', 30)
    if (result === 'healed') {
      const healed = event.hp - fighter.hp
      if (healed) pop(side, '+' + healed, above(4), 'dmg', '#7cf25a', 46)
      else pop(side, 'ALREADY FULL', above(4), 'word', '#7cf25a', 32)
      burst(above(1.6), 50, ['#7cf25a', GOLD], 4, { grav: 5, life: 1.2 })
      ring(above(0), '#7cf25a', 3, { flat: true })
      sound.play('eat')
    }
    if (POWER_UPS.has(move) && !reply.dmg) {
      pop(side, 'POWER +' + rulebook.rules.power.charge, above(4.6), 'word', color, 36)
      ring(above(0), color, 4.5, { flat: true, life: 0.7 })
      orb(above(1.6), color, 2.4, 0.35)
      burst(above(0.3), 40, [color, '#fff'], 7, { grav: 6, life: 1 })
      feel.shakeBy(0.2)
    }
    if (event.limit) show.after(0.3, () => breakLimit(side, above))
    Object.assign(fighter, { last: event, hp: event.hp, stunned: event.stunned, power: event.power })
    if (event.limit) fighter.brokeLimit = true
    if (powerBefore < 9 && fighter.power >= 9)
      show.after(0.6, () => {
        pop(side, "IT'S OVER 9000!", above(6), 'word', GOLD, 48, 1.6)
        sound.play('power')
      })
  }

  function breakLimit(side, above) {
    pop(side, 'LIMIT BREAK', above(5.4), 'word', '#fff2a0', 54, 1.5)
    ring(above(0), GOLD, 8, { flat: true, life: 0.9 })
    orb(above(1.8), GOLD, 5, 0.7)
    burst(above(1), 90, [GOLD, '#fff'], 12, { grav: 4, life: 1.2 })
    debris(above(0), 26, 8)
    feel.speedLines = Math.max(feel.speedLines, 0.7)
    feel.shakeBy(0.4)
    sound.play('power')
    feel.cheer = 1.4
  }

  function knockout({ pos }) {
    const at = V3(pos.x, pos.y + 1.6, pos.z)
    Object.assign(feel, { flash: 0.5, shake: 1, freeze: 0.3, negative: 0.1, punch: 1.3, speedLines: 1, cheer: 2 })
    orb(at, GOLD, 9, 0.8)
    ring(at, GOLD, 16, { life: 1.1 })
    ring(at, '#fff', 20, { flat: true, life: 1.2 })
    burst(at, 150, ['#fff', GOLD, '#ff4d6d'], 30, { life: 1.6 })
    debris(at, 50, 14)
    crater(at.x, 3.6, at.z)
    stage.crowd.wave()
    message('K.O.')
    show.after(1.5, () => message(''))
    sound.music(0)
    sound.play('ko')
  }

  return { finishBeat }
}
