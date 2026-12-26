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
}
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
    if (ac) document.hidden ? ac.suspend() : on && ac.resume()
  })
  return {
    get on() {
      return on
    },
    get running() {
      return !!live()
    },
    get songs() {
      return songs
    },
    get volume() {
      return volume
    },
    async unlock() {
      if (!on) return
      boot()
      await mixer.ac.resume()
    },
    async set(v) {
      on = v
      saved('sound', v ? 'on' : 'off')
      if (v) {
        boot()
        await mixer.ac.resume()
      }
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
      if (under > 1 || (band.heat() && !rank)) return
      heard[id] = now()
      if (under < 0)
        busy = { rank, until: now() + (name === 'impact' ? 0.16 + (arg?.h ?? 0.3) * 0.45 : (RINGS[name] ?? 0)) }
      const { ac, hits, sfx } = mixer
      const p = ac.createStereoPanner()
      const g = ac.createGain()
      g.gain.value = under < 0 ? 1 : under ? 0.4 : 0.6
      p.pan.value = Math.max(-0.7, Math.min(0.7, pan))
      p.connect(g).connect(HEAVY.has(name) ? hits : sfx)
      mixer.to = p
      try {
        bank[name](arg)
      } finally {
        mixer.to = sfx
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
      if (live()) {
        const { hum } = mixer
        hum.g.gain.setTargetAtTime(level * (band.heat() ? 0.035 : 0.07), now(), 0.15)
        hum.f.frequency.setTargetAtTime(150 + level * 520, now(), 0.15)
      }
    },
    /** The room: a low murmur that rises with the excitement of the crowd. */
    crowd(level) {
      if (live()) {
        const { air } = mixer
        air.g.gain.setTargetAtTime((0.025 + Math.min(1.5, level) * 0.07) * (band.heat() ? 0.5 : 1), now(), 0.25)
        air.f.frequency.setTargetAtTime(280 + level * 260, now(), 0.25)
      }
    },
    /** 0 stops the music, 1 to 6 is the round. */
    music: band.play,
    heat: band.setHeat,
    energy: band.setEnergy,
  }
}
