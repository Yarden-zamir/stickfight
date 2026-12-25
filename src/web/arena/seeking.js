import { poseAngles } from './fighters/poses.js'
import { $, message } from './lib/dom.js'
import { FLIGHT, LANE, SIDES, tileX } from './lib/ring.js'

/** Jumps to any moment of the match. */
export function createSeeking({
  show,
  fighters,
  sound,
  stage,
  finale,
  picture,
  sparkRun,
  texts,
  track,
  hud,
  director,
  rounds,
  playback,
}) {
  const { clearScene, resetFighter, beginRound, nextBeat, fightBeat, beginFinale } = rounds
  const { step } = playback

  /** Goes to a beat and lets it play from the spark on. Works backwards, forwards and across rounds. */
  function goTo(roundIndex, beatIndex) {
    const { rounds: all, status } = show.match
    if (show.preview) roundIndex = show.roundIndex
    if (!all[roundIndex]) return roundIndex >= all.length && status === 'done' && show.match.b ? beginFinale() : null
    const n = all[roundIndex].beats.length
    if (beatIndex < 0)
      return roundIndex && !show.preview
        ? goTo(roundIndex - 1, all[roundIndex - 1].beats.length - 1)
        : beginRound(roundIndex)
    if (beatIndex >= n) return roundIndex + 1 < all.length ? beginRound(roundIndex + 1) : goTo(roundIndex, n - 1)
    const p = show.paused
    route(roundIndex, beatIndex, 0.02)
    if (p) seek(roundIndex, beatIndex, -1)
  }

  /** Shows a beat from the moment its spark leaves. */
  function route(roundIndex, beatIndex, seconds) {
    seek(roundIndex, beatIndex, 0.01)
    show.beatIndex = beatIndex - 1
    nextBeat()
    while (show.phase === 'route' && show.t < seconds) step(1 / 60)
    draw()
  }

  /** Shows one beat of one round at a moment of it. Also used to check single frames. */
  function seek(roundIndex, beatIndex, until) {
    if (roundIndex === 'end') {
      beginFinale()
      while (show.t < until) step(1 / 60)
      return draw()
    }
    const hushed = sound.hush
    sound.hush = true
    beginRound(roundIndex)
    clearScene()
    message('')
    if (beatIndex) pickUp(show.match.rounds[roundIndex].beats, beatIndex)
    show.beatIndex = beatIndex - 1
    nextBeat()
    if (show.phase === 'route') {
      show.t = 99
      sparkRun.moveSparks()
      fightBeat()
    }
    director.moveCamera(1)
    let n = 0
    if (until < 0) until = show.score.last + 0.02
    while (show.t < until && show.beatIndex === beatIndex && n++ < 600) step(1 / 60)
    sound.hush = hushed
    draw()
  }

  /** Puts both fighters where the beat before b left them. A jump also shows what just happened. */
  function pickUp(beats, beatIndex) {
    show.beatIndex = beatIndex - 1
    for (const side of SIDES) fighters[side].hp = beats[beatIndex - 2]?.[side].hp ?? 100
    show.caption = texts.tellBeat(beats[beatIndex - 1])
    for (const side of SIDES) {
      const fighter = fighters[side]
      const q = beats[beatIndex - 1][side]
      resetFighter(side, q.x)
      Object.assign(fighter, {
        hp: q.hp,
        stamina: q.st,
        power: q.power ?? 0,
        fly: !!q.air,
        stunned: q.stunned,
        brokeLimit: beats.slice(0, beatIndex).some(k => k[side].limit),
      })
      fighter.pos.set(tileX(q.x), q.air ? FLIGHT : 0, (q.z || 0) * LANE)
      fighter.angles = poseAngles(q.stunned ? 'down' : q.air ? 'hover' : 'idle')
      fighter.keyframe = null
      if (q.stunned) fighter.floorClock = 0
    }
  }

  function draw() {
    hud.drawHud()
    picture.render()
  }

  /** Everything up to a round has been seen: stand where the last one ended and wait for the next. */
  function standBy(roundIndex) {
    const before = show.match.rounds[roundIndex - 1]
    for (let i = 0; i < roundIndex; i++) {
      show.watched[i] = show.match.rounds[i].beats.length - 1
      show.finished[i] = 1
    }
    if (before) seek(roundIndex - 1, before.beats.length - 1, -1)
    else emptyRing()
    show.phase = 'wait'
    show.roundIndex = roundIndex
    track.markTabs()
    sound.music(0)
    draw()
  }

  /** As the page looks before the first round. */
  function emptyRing() {
    clearScene()
    stage.setScene(0)
    finale.showFinale(false)
    resetFighter('a', 4)
    resetFighter('b', 8)
    show.boards = null
    for (const side of SIDES) $('d' + side).innerHTML = $('c' + side).innerHTML = ''
  }

  /** Takes the match up again at a moment that was left before. */
  function goBackTo({ phase, roundIndex, beatIndex, t }) {
    if (phase === 'wait') return standBy(roundIndex)
    if (phase === 'intro') return beginRound(roundIndex)
    if (phase === 'route') return route(roundIndex, beatIndex, t)
    if (phase === 'beat') return seek(roundIndex, beatIndex, t)
    sound.hush = true
    if (phase === 'end') seek('end', 0, t)
    else {
      seek(roundIndex, show.match.rounds[roundIndex].beats.length - 1, -1)
      nextBeat()
      show.t = t
    }
    sound.hush = false
  }

  return { goTo, route, seek, standBy, goBackTo }
}
