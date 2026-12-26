import { clockU } from './lib/shaders.js'
import { clamp } from './lib/math.js'
import { PACE, calm } from './lib/ring.js'
import { message } from './lib/dom.js'
import { SCENES } from './stage/scenes.js'

/** The clock: moves everything on, frame by frame. */
export function createPlayback({
  show,
  feel,
  fighters,
  sound,
  stage,
  effects,
  props,
  finale,
  ki,
  picture,
  sparkRun,
  pops,
  talk,
  track,
  hud,
  director,
  movement,
  contacts,
  aftermath,
  surroundings,
  rounds,
}) {
  const { crowd, flashLight } = stage
  const { beginRound, nextBeat, fightBeat, beginFinale } = rounds
  const { moveFighters } = movement
  const listeners = []
  let onFrame = null
  let last = 0
  let drawn = [] // the moment that the page shows
  let drawnSize = ''
  let owed = true // the picture of it was not drawn yet
  let announced = show.phase

  /** One step of the fight's own clock. Everything that moves, moves here. */
  function step(dt) {
    show.clock += dt
    clockU.value = show.clock
    const real = dt
    if (feel.freeze > 0) {
      feel.freeze -= dt
      dt *= 0.06
    }
    advance(dt)
    runTimers(dt)
    props.beginFrame()
    if (show.phase === 'end') finale.playFinale(dt)
    else {
      moveFighters(dt)
      ki.playKi(dt)
    }
    props.showBolts()
    effects.updateEffects(dt, SCENES[show.sceneIndex()].ground)
    surroundings.updateSurroundings(dt)
    director.moveCamera(real)
    talk.ageSqueaks(dt)
    pops.agePops(dt)
    fadeFeel(real)
    sound.crowd(0.25 + feel.cheer * 0.7)
    const calmsDown = show.phase === 'end' ? clamp(2 - show.t / 4) : show.phase === 'wait' ? 0 : 1 // no hum without an end
    sound.aura(calmsDown * clamp((fighters.a.glow + fighters.b.glow) / 2.2))
  }

  /** Moves the story on: how far this phase is, and what comes after it. */
  function advance(dt) {
    if (['intro', 'route', 'beat', 'outro', 'end'].includes(show.phase))
      show.t += dt * (show.phase === 'beat' ? feel.slowMotion / show.beatSeconds : 1)
    const stay = show.phase === 'outro' && !show.round.ko ? 5 : 3.6
    const end = show.phase === 'beat' ? show.score.end : show.phase === 'outro' ? stay + 0.01 : 0
    // A preview shows no result: its last beat stays until the preview begins again.
    const last = show.preview && show.phase === 'beat' && show.beatIndex === show.round.beats.length - 1
    show.held = ((show.turnByTurn && !show.skipHold) || last) && end > 0 && show.t >= end
    if (show.held) show.t = end - 0.001 // Turn by turn: hold the last pose until the viewer asks for more.
    if (show.phase === 'beat' && feel.slowMotion < 1) feel.slowMotion = Math.min(1, feel.slowMotion + dt * 0.9)
    if (show.phase === 'intro') playIntro()
    else if (show.phase === 'route') {
      if (sparkRun.moveSparks()) fightBeat()
    } else if (show.phase === 'beat') playBeat()
    else if (show.phase === 'outro' && show.t > stay) afterRound()
  }

  function playIntro() {
    show.cue('deal1', 0.05, () => sound.play('deal'))
    show.cue('deal2', 1.35, () => sound.play('deal'))
    show.cue('talk', 0.5, () => talk.commentOn(-1))
    show.cue('fight', 2.7, () => {
      crowd.wave()
      sound.play('fight')
      feel.punch = calm ? 0 : 0.8
    })
    if (show.t > 3.4) {
      message('')
      nextBeat()
    }
  }

  function playBeat() {
    if (show.played < show.score.list.length && show.t >= show.score.list[show.played].t) {
      while (show.played < show.score.list.length && show.t >= show.score.list[show.played].t)
        contacts.playContact(show.score.list[show.played++])
      moveFighters(0) // both bodies take their contact pose before either limb aims
    }
    if (!show.told && show.played === show.score.list.length && show.t >= show.score.last) aftermath.finishBeat()
    if (show.boards && show.t > show.score.end - 0.14 && !show.cued.near && show.round.beats[show.beatIndex + 1]) {
      show.cued.near = 1
      sparkRun.sayNext()
    }
    if (show.t >= show.score.end) nextBeat()
  }

  function afterRound() {
    if (show.roundIndex + 1 < show.match.rounds.length) beginRound(show.roundIndex + 1)
    else if (show.match.status === 'done') beginFinale()
    else {
      show.phase = 'wait'
      show.roundIndex++
      track.markTabs()
      sound.music(0)
    }
  }

  function runTimers(dt) {
    show.timers.forEach(q => (q.l -= dt))
    const due = show.timers.filter(q => q.l <= 0)
    show.timers = show.timers.filter(q => q.l > 0)
    due.forEach(q => q.fn())
  }

  function fadeFeel(real) {
    feel.shake *= Math.exp(-6.5 * real)
    feel.flash *= Math.exp(-9 * real)
    feel.negative -= real
    feel.punch *= Math.exp(-5 * real)
    feel.speedLines *= Math.exp(-4.5 * real)
    feel.cheer *= Math.exp(-1.6 * real)
    flashLight.intensity *= Math.exp(-9 * real)
  }

  /** What is on. While nothing of this changes, a paused picture is still right. */
  const moment = () => {
    const { match, phase, roundIndex, beatIndex, t, clock, preview, paused, held } = show
    return [match, phase, roundIndex, beatIndex, t, clock, preview, paused, held, picture.size(), document.fonts.status]
  }

  function draw() {
    const now = moment()
    if (!show.paused || now.some((value, i) => value !== drawn[i])) {
      if (show.paused && picture.size() !== drawnSize) director.settle() // a turned phone needs another view
      drawnSize = picture.size()
      drawn = now
      owed = true
      hud.drawHud()
    }
    if (!owed || !picture.isSeen()) return
    owed = false
    picture.render()
  }

  /** Short steps keep every movement the same at 2x. */
  function frame(now) {
    requestAnimationFrame(frame)
    const ms = now - last
    announce()
    // Between the rounds only the crowd moves, for as long as somebody thinks: half the frames are enough, or none.
    if (show.phase === 'wait' && !picture.isSeen()) {
      sound.crowd(0)
      sound.aura(0)
      return
    }
    if (show.phase === 'wait' && ms < 25) return
    last = now
    let dt = Math.min(0.05, ms / 1000 || 0) * show.speed * PACE
    if (!show.paused) for (; dt > 0; dt -= 1 / 40) step(Math.min(dt, 1 / 40))
    draw()
    if (ms < 400 && !show.paused && show.phase !== 'wait' && picture.isSeen()) picture.keepUp(ms)
    onFrame?.(ms)
    announce()
  }

  /** Tells the page about a new phase of the match. A preview is not one. */
  function announce() {
    if (show.preview || show.phase === announced) return
    announced = show.phase
    listeners.forEach(listener => listener(announced))
  }

  const state = () => ({
    phase: show.phase,
    round: show.roundIndex + 1,
    beat: show.beatIndex + 1,
    preview: show.preview,
    paused: show.paused,
  })

  return {
    step,
    state,
    start: () => requestAnimationFrame(frame),
    /** The preview looks after itself with this. */
    eachFrame: listener => (onFrame = listener),
    onPhase: listener => void listeners.push(listener),
  }
}
