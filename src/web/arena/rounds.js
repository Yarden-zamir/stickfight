import { BEATS, isMeltdown, isOvertime } from '../../engine/index.js'
import { SPAN, compose, dice } from './fight/score.js'
import { poseAngles } from '../figure/poses.js'
import { $ } from './lib/dom.js'
import { V3 } from './lib/math.js'
import { GOLD, PACE, SIDES, calm, startOf, tileX } from './lib/ring.js'

/** The order of a fight: a round begins, beat follows beat, a result, the finale. */
export function createRounds({
  show,
  feel,
  fighters,
  sound,
  stage,
  effects,
  sparkles,
  finale,
  old,
  boards,
  sparkRun,
  moods,
  pops,
  talk,
  track,
  director,
  paths,
  surroundings,
  signs,
}) {
  const { setScene, setFinaleScene } = stage
  const { dealBoards, clearCard, showBestCards } = boards
  const { sendSparks, holdSparks, showPlayed } = sparkRun
  const { markTabs } = track

  $('count').addEventListener('animationend', () => ($('count').className = '')) // its place is free again

  /** Wipes whatever the last scene left behind. */
  function clearScene() {
    talk.hushCrowd()
    show.lastBlow = false
    director.forgetShots()
    pops.clearPops()
    $('count').className = ''
    surroundings.drainFlood()
    show.timers = []
    show.tell([])
    effects.clearEffects()
    feel.shake = feel.flash = feel.negative = feel.punch = feel.speedLines = feel.freeze = 0
    feel.kick.set(0, 0, 0)
    feel.kickSpeed.set(0, 0, 0)
    for (const side of SIDES) fighters[side].struck = 0
  }

  function resetFighter(side, x) {
    const fighter = fighters[side]
    Object.assign(fighter, {
      event: null,
      stunned: false,
      brokeLimit: false,
      fly: false,
      spin: 0,
      flip: 0,
      keyframe: null,
      loose: 0,
      headAt: null,
      held: null,
      aim: null,
      floor: 'down',
      floorT: 1,
      reach: 0,
      golden: 0,
      floorClock: null,
      yaw: side === 'a' ? 0 : Math.PI,
      hit: null,
      fall: null,
      flinch: null,
      push: null,
      landing: null,
      blows: [],
      pains: [],
      stance: null,
      mood: null,
      cheesed: false,
    })
    fighter.pos.set(tileX(x), 0, 0)
    fighter.to = fighter.pos.clone()
    fighter.drift = V3()
    fighter.wander = V3()
    fighter.angles = poseAngles('idle')
    fighter.trail.length = 0
    fighter.feet.forEach(q => {
      q.w = 0
      q.k = 1
    })
  }

  function beginRound(roundIndex) {
    show.roundIndex = roundIndex
    show.beatIndex = -1
    show.t = 0
    show.skipHold = show.held = false
    show.phase = 'intro'
    feel.slowMotion = 1
    show.cued = {}
    show.taunts = []
    clearScene()
    setScene(roundIndex % 6)
    finale.showFinale(false)
    const round = show.match.rounds[roundIndex]
    for (const side of SIDES) {
      resetFighter(side, startOf(side))
      Object.assign(fighters[side], {
        hp: 100,
        last: null, // the last beat that is over, as it was for this fighter
        power: show.hasPower ? roundIndex : 0,
      })
      if (round.taunts[side]) show.taunts.push({ s: side, text: round.taunts[side] })
    }
    dealBoards(round)
    markTabs()
    sound.music(show.paused ? 0 : roundIndex + 1)
    sound.heat(0)
    sound.energy(0)
    sound.play('gong')
  }

  /** On to the next beat, or to the result when there is none. */
  function nextBeat() {
    show.beatIndex++
    show.t = 0
    show.skipHold = show.held = false
    feel.slowMotion = 1
    show.cued = {}
    moods.updateMoods(show.beatIndex - 1) // the caption stays, like a subtitle, until the next one replaces it
    if (show.beatIndex >= show.round.beats.length) return showResult()
    if (!show.boards) return fightBeat()
    for (const side of SIDES) {
      fighters[side].event = null
      fighters[side].spin = fighters[side].flip = 0
    }
    show.phase = 'route'
    sendSparks()
    holdSparks(show.preview ? 0 : countdown()) // the numbers of the meltdown belong to the show
  }

  function showResult() {
    const round = show.round
    show.phase = 'outro'
    show.beatSeconds = 1
    clearCard('a')
    clearCard('b')
    showBestCards(round)
    show.finished[show.roundIndex] = 1
    markTabs()
    for (const side of SIDES) {
      fighters[side].event = null
      fighters[side].spin = fighters[side].flip = 0
    }
    sound.heat(0)
    if (round.ko) sound.play('cheer')
    else {
      sound.music(0)
      sound.play('decision')
      show.after(1.55, () => sound.play(round.winner ? 'cheer' : 'gong'))
    }
    if (!round.winner) return
    for (let i = 0; i < round.prize + round.bonus; i++)
      show.after((round.ko ? 0.3 : 1.7) + i * 0.16, () => {
        sound.play('wedge', i)
        sparkles.burst(V3(fighters[round.winner].pos.x, 5, 0), 16, [GOLD, '#ff9f1c'], 5)
      })
  }

  /** The finale of a round: the last four beats count down on screen, overtime has its own banner. */
  function countdown() {
    const n = show.beatIndex + 1
    const h = show.heat()
    const low = Math.min(fighters.a.hp, fighters.b.hp)
    sound.energy(low < 30 ? 3 : low < 65 ? 2 : show.beatIndex > 1 ? 1 : 0)
    if (h <= 1) {
      sound.heat(0)
      return 0
    }
    const over = isOvertime(n)
    const left = BEATS + 1 - n
    const first = !(over ? isOvertime(n - 1) : isMeltdown(n - 1))
    const about = banner => (first && signs.word(banner) ? `<i>${signs.word(banner)}</i>` : '')
    $('count').innerHTML = over
      ? `<small>${first ? 'Nobody fell' : 'Still standing'}</small><b class="ot">OVERTIME</b>${about('overtime')}`
      : `<small>${first ? 'MELTDOWN' : left === 1 ? 'Last beat' : 'Finish it'}</small><b>${left}</b>${about('meltdown')}`
    const wait = show.paused ? 0 : sound.strike(over ? 5 : 5 - left, first)
    const later = wait * show.speed * PACE // the number appears on the strike
    $('count').className = ''
    $('count').style.animationDelay = wait.toFixed(3) + 's'
    void $('count').offsetWidth
    $('count').className = first ? 'go long' : 'go'
    show.after(later, () => {
      feel.cheer = Math.max(feel.cheer, 0.6)
      if (!calm) {
        feel.shake = Math.max(feel.shake, first ? 0.4 : 0.18)
        feel.punch = Math.max(feel.punch, 0.4)
      }
    })
    return later + (first ? 1.7 : 0.85)
  }

  /** The blow itself: composes the beat, places both fighters and plans the camera. */
  function fightBeat() {
    const round = show.round
    const beat = round.beats[show.beatIndex]
    show.t = 0
    show.cued = {}
    show.phase = 'beat'
    show.told = false
    show.played = 0
    show.beatSeconds = SPAN
    show.watched[show.roundIndex] = Math.max(show.watched[show.roundIndex] ?? -1, show.beatIndex - 1)
    if (show.boards) showPlayed()
    else for (const side of SIDES) old.playCard(side, beat[side])
    show.score = compose(beat, [show.match.match, show.roundIndex, show.beatIndex].join())
    for (const side of SIDES) {
      Object.assign(fighters[side], {
        event: beat[side],
        spin: 0,
        flip: 0,
        hit: null,
        fall: null,
        landing: null,
        held: null,
        footing: null,
        combo: 0,
        smearOf: null,
        dice: dice(show.match.match, show.roundIndex, show.beatIndex, side),
        blows: show.score.list.filter(c => c.by === side && c.limb),
        pains: show.score.list.filter(c => c.to === side),
        hitTime: show.score.at[side] ?? 0.3,
      })
    }
    paths.planPaths()
    show.lastBlow = round.ko && show.beatIndex === round.beats.length - 1
    director.planShots()
  }

  function beginFinale() {
    show.phase = 'end'
    show.t = 0
    show.taunts = []
    clearScene()
    setFinaleScene()
    finale.showFinale(true)
    clearCard('a')
    clearCard('b')
    markTabs()
    sound.music(0)
    sound.play('dragon')
    for (const side of SIDES) {
      resetFighter(side, side === 'a' ? 5 : 7)
      Object.assign(fighters[side], { power: 5, hp: 100 })
    }
  }

  return { clearScene, resetFighter, beginRound, nextBeat, fightBeat, beginFinale }
}
