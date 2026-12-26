import { createBand } from './band.js'
import { createBank } from './bank.js'
import { createMixer } from './mixer.js'
import { createVoices, hz } from './voices.js'

// Every sound is synthesised here. No samples, no downloads.
// Rule: nothing short, high and repeated. Rhythm comes from drums below 200 Hz, never from clicks or hi-hats.
// Who may be heard over whom. While a sound rings, one rank below is played softly and anything lower stays silent.
const RANK = {
  ko: 5,
  win: 4,
  decision: 4,
  impact: 3,
  parry: 3,
  wall: 3,
  beam: 3,
  tap: 2,
  block: 2,
  thud: 2,
  power: 2,
  boo: 2,
  splat: 2,
  grumble: 1,
  charge: 2,
  fight: 2,
  gong: 2,
  eat: 2,
  dragon: 2,
  swing: 1,
  dash: 1,
  blast: 1,
  vanish: 1,
  cheer: 1,
  ooh: 1,
  deal: 1,
}
/** These lie under everything else. Nothing silences them, and they silence nothing. */
const BEDS = new Set(['cheer', 'ooh', 'wedge'])
const RINGS = {
  ko: 1.5,
  win: 2,
  decision: 1.6,
  parry: 0.45,
  wall: 0.6,
  beam: 0.7,
  block: 0.15,
  thud: 0.15,
  power: 0.5,
  boo: 0.5,
  eat: 0.5,
  gong: 0.4,
  fight: 0.4,
}
const HEAVY = new Set(['impact', 'tap', 'block', 'parry', 'wall', 'thud', 'ko'])
const saved = (k, v) => {
  try {
    return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v)
  } catch {
    return null
  }
} // storage can be blocked

export function createSound() {
  let on = saved('sound') !== 'off'
  let songs = saved('music') !== 'off'
  let volume = Math.min(1, Math.max(0, +(saved('volume') ?? 0.8)))
  let busy = { rank: -1, until: 0 }
  let hush = false
  let ready = false // the browser has allowed sound
  let held = false
  let holding = 0
  let around = {} // the last levels of the room
  const heard = {}
  const mixer = createMixer()
  const voices = createVoices(mixer)
  const band = createBand({ mixer, voices })
  const bank = createBank({ mixer, voices, band })
  const { now } = mixer
  const live = () => on && mixer.ac?.state === 'running'
  const boot = () => mixer.ac || mixer.boot({ volume: on ? volume : 0, songs, root: hz(band.root() - 12) })

  setInterval(() => live() && songs && band.keepPlaying(), 60)
  document.addEventListener('visibilitychange', () => {
    const { ac } = mixer
    if (ac) document.hidden ? ac.suspend() : on && !held && ac.resume()
  })

  async function wake() {
    boot()
    await mixer.ac.resume()
    ready = true
    if (held) await mixer.ac.suspend()
  }

  /** Whether a level of the room has changed enough to tell the sound card. It is asked in every step of the fight. */
  function changes(what, level) {
    const now = level + (band.heat() ? 10 : 0)
    if (!live() || (now ? Math.abs(now - around[what]) < 0.02 : around[what] === 0)) return false
    around[what] = now
    return true
  }

  return {
    get on() {
      return on
    },
    get running() {
      return !!(live() || (on && held && ready)) // a pause is not silence that a tap has to end
    },
    get songs() {
      return songs
    },
    get volume() {
      return volume
    },
    async unlock() {
      if (on) await wake()
    },
    async set(v) {
      on = v
      saved('sound', v ? 'on' : 'off')
      if (v) await wake()
      mixer.out?.gain.setTargetAtTime(v ? volume : 0, now(), 0.03)
    },
    setVolume(v) {
      volume = v
      saved('volume', v)
      if (on) mixer.out?.gain.setTargetAtTime(v, now(), 0.03)
    },
    setMusic(v) {
      songs = v
      saved('music', v ? 'on' : 'off')
      mixer.band?.gain.setTargetAtTime(v ? 1 : 0, now(), 0.08)
    },
    /** pan runs from -1 to 1. Two fighters often trigger the same sound on the same beat: once is enough, except for blows that trade. */
    play(name, arg, pan = 0) {
      const id = name === 'impact' ? name + arg?.side : name
      const rank = RANK[name] ?? 0
      if (!live() || hush || now() - (heard[id] ?? -1) < 0.07) return
      const under = now() < busy.until ? busy.rank - rank : -1
      const bed = BEDS.has(name)
      if (!bed && (under > 1 || (band.heat() && !rank))) return
      heard[id] = now()
      if (under < 0 && !bed)
        busy = { rank, until: now() + (name === 'impact' ? 0.16 + (arg?.h ?? 0.3) * 0.45 : (RINGS[name] ?? 0)) }
      const { ac, blows, effects } = mixer
      const way = (to, louder = 1) => {
        const p = ac.createStereoPanner()
        const g = ac.createGain()
        g.gain.value = louder * (under < 0 ? 1 : under ? 0.4 : 0.6)
        p.pan.value = Math.max(-0.7, Math.min(0.7, pan))
        p.connect(g).connect(to)
        return p
      }
      mixer.to = way(HEAVY.has(name) ? blows : effects)
      mixer.beside = name === 'impact' ? way(effects, 1.15) : null
      try {
        bank[name](arg)
      } finally {
        mixer.to = effects
      }
    },
    /** Another scene begins: nothing of the last one goes on. */
    cut() {
      mixer.cut()
      busy = { rank: -1, until: 0 }
    },
    /** A pause stops the clock of the sound. Everything goes on from there afterwards, music and effects. */
    hold(v) {
      held = v
      clearTimeout(holding)
      const { ac, out } = mixer
      if (!ac || !ready) return
      if (v) {
        out.gain.setTargetAtTime(0, now(), 0.012)
        holding = setTimeout(() => ac.suspend(), 70)
      } else {
        out.gain.setTargetAtTime(on ? volume : 0, now(), 0.012)
        if (!document.hidden) ac.resume()
      }
    },
    /** The strike of the countdown. Answers how many seconds from now it comes. */
    strike(level, first) {
      if (!live() || hush) return 0
      const at = band.strike(level, first, songs)
      busy = { rank: 3, until: now() + at + 0.3 }
      return at
    },
    get hush() {
      return hush
    },
    set hush(v) {
      hush = v
    },
    /** 0 is silence, 1 is both fighters at full power. */
    aura(level) {
      if (changes('aura', level)) {
        const { hum } = mixer
        hum.g.gain.setTargetAtTime(level * (band.heat() ? 0.035 : 0.07), now(), 0.15)
        hum.f.frequency.setTargetAtTime(150 + level * 520, now(), 0.15)
      }
    },
    /** The room: a low murmur that rises with the excitement of the crowd. 0 is silence. */
    crowd(level) {
      if (changes('crowd', level)) {
        const { air } = mixer
        air.g.gain.setTargetAtTime(
          (level && 0.025 + Math.min(1.5, level) * 0.07) * (band.heat() ? 0.5 : 1),
          now(),
          0.25,
        )
        air.f.frequency.setTargetAtTime(280 + level * 260, now(), 0.25)
      }
    },
    /** 0 stops the music, 1 to 6 is the round. */
    music: band.play,
    heat: band.setHeat,
    energy: band.setEnergy,
  }
}
