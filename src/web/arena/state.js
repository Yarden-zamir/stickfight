import { V3 } from './lib/math.js'
import { calm } from './lib/ring.js'

/**
 * What every part of the arena reads.
 * `show` says what is on: the match, the round, the beat and how far it is.
 * `feel` says how hard it hits right now: values that jump up with a blow and fade by themselves.
 * `fighters` holds the two drawn bodies. The engine's word for them is in `fighters.a.event`.
 */
export function createState() {
  const fighters = { a: {}, b: {} }

  const show = {
    match: null,
    preview: false, // a simulated round is on, not the match
    /** missing, wait, intro, route (the sparks run), beat (the blow), outro (the result) or end (the finale). */
    phase: 'wait',
    roundIndex: 0,
    beatIndex: -1,
    t: 0, // time in this phase: seconds, or parts of a beat during the blow
    beatSeconds: 1.3,
    clock: 0, // seconds of the fight's own time since the page opened
    speed: 1,
    paused: false,
    turnByTurn: false,
    skipHold: false, // the viewer already asked for the next turn
    held: false, // turn by turn: waiting for the viewer
    score: { list: [], at: {}, end: 0.6, last: 0.3 }, // see fight/score.js
    played: 0, // contacts of the score that have landed
    told: false, // the beat has been summed up
    lastBlow: false, // this beat ends in a knockout
    /** What the last beat brought, as lines of HTML, and since when it can be read. */
    caption: { lines: [], beat: -1, at: 0 },
    taunts: [],
    boards: null, // the drawn boards, or null for matches from before the boards
    watched: {}, // round index: last beat that may be told, so that nothing is given away
    finished: {}, // round index: seen to its end
    cued: {},
    timers: [],

    get round() {
      return show.match?.rounds[show.roundIndex]
    },
    get beat() {
      return show.round.beats[show.beatIndex]
    },
    get fighting() {
      return show.phase === 'beat' || show.phase === 'route'
    },
    /** Fighters had no power in the oldest matches. */
    get hasPower() {
      return show.match.old?.power !== false
    },
    /** Damage of this beat is multiplied by this much. More than 1 is the meltdown. */
    heat: () => (show.fighting ? show.beat?.heat || 1 : 1),
    /** Which of the six arenas is on. */
    sceneIndex: () => (show.phase === 'end' ? 5 : show.match ? show.roundIndex % 6 : 0),
    tell: lines => (show.caption = { lines, beat: show.beatIndex, at: show.clock }),
    /** Runs fn after some seconds of the fight's clock. */
    after: (seconds, fn) => show.timers.push({ l: seconds, fn }),
    /** Runs fn once in this phase, when its time has come. */
    cue(key, at, fn) {
      if (show.cued[key] || show.t < at) return
      show.cued[key] = 1
      fn()
    },
  }

  const feel = {
    freeze: 0, // seconds the picture stands still after a blow
    slowMotion: 1,
    shake: 0,
    flash: 0,
    negative: 0,
    punch: 0, // the camera jumps in
    speedLines: 0,
    dark: 0,
    cheer: 0,
    flood: 0,
    kick: V3(), // a spring that the blows push the camera with
    kickSpeed: V3(),
    fans: { a: 0, b: 0 },
    temper: { a: 0, b: 0 },
    shakeBy(strength) {
      feel.shake = Math.max(feel.shake, calm ? 0 : strength)
    },
  }

  return { show, feel, fighters }
}
