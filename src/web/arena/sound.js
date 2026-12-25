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

// One tune per arena. Notes are semitones from the root; a chord is [root, third, fifth].
const m = [0, 3, 7]
const M = [0, 4, 7]
const R = null
const TUNES = [
  {
    name: 'Cellar March',
    bpm: 112,
    root: 45,
    chords: [
      [0, m],
      [-4, M],
      [-2, M],
      [-5, m],
    ],
    bass: [0, R, R, 0, R, R, 7, R, 0, R, R, 0, 5, R, 7, R],
    lead: [12, R, R, 15, R, 14, R, R, 12, R, 10, R, 7, R, R, R, 12, R, R, 15, R, 17, R, R, 19, R, 17, R, 15, R, 14, R],
    drum: 'x..x..x.x..x..x.',
    voice: 'triangle',
  },
  {
    name: 'Neon Rooftop',
    bpm: 126,
    root: 42,
    chords: [
      [0, m],
      [3, M],
      [-2, M],
      [-4, M],
    ],
    bass: [0, R, 0, R, 12, R, 0, R, 0, R, 0, R, 10, R, 7, R],
    lead: [19, R, 17, R, 15, R, R, R, 14, R, 15, R, 17, R, R, R, 19, R, 22, R, 24, R, R, R, 22, R, 19, R, 17, R, R, R],
    drum: 'x...x...x...x.x.',
    voice: 'sawtooth',
  },
  {
    name: 'Dojo Dawn',
    bpm: 96,
    root: 50,
    chords: [
      [0, m],
      [-2, M],
      [-4, M],
      [-2, M],
    ],
    bass: [0, R, R, R, R, R, 0, R, R, R, 7, R, R, R, R, R],
    lead: [12, R, R, R, 13, R, 12, R, 8, R, R, R, 7, R, R, R, 5, R, 7, R, 8, R, R, R, 12, R, 8, R, 7, R, R, R],
    drum: 'x.....x.x...x...',
    voice: 'sine',
  },
  {
    name: 'Mouse Hole Groove',
    bpm: 118,
    root: 47,
    chords: [
      [0, M],
      [5, M],
      [-3, m],
      [7, M],
    ],
    bass: [0, R, R, 4, R, R, 7, R, 9, R, R, 7, R, R, 4, R],
    lead: [12, R, 14, R, 16, R, R, 19, R, R, 16, R, 14, R, 12, R, 9, R, 12, R, 14, R, R, 16, R, R, 14, R, 12, R, R, R],
    drum: 'x..x....x..x..x.',
    voice: 'triangle',
  },
  {
    name: 'Cheese Moon',
    bpm: 88,
    root: 41,
    chords: [
      [0, M],
      [2, M],
      [-3, m],
      [5, M],
    ],
    bass: [0, R, R, R, R, R, R, R, 7, R, R, R, R, R, R, R],
    lead: [19, R, R, R, 18, R, R, R, 14, R, R, R, R, R, R, R, 16, R, R, R, 12, R, R, R, 11, R, R, R, R, R, R, R],
    drum: 'x.......x.....x.',
    voice: 'sine',
  },
  {
    name: 'Fondue Volcano',
    bpm: 138,
    root: 40,
    chords: [
      [0, m],
      [1, M],
      [-2, M],
      [1, M],
    ],
    bass: [0, 0, R, 0, 0, R, 1, R, 0, 0, R, 0, 3, R, 1, R],
    lead: [12, R, 13, R, 15, R, 13, R, 12, R, R, R, 10, R, 12, R, 19, R, 18, R, 15, R, 13, R, 12, R, R, R, R, R, R, R],
    drum: 'x.x...x.x.x...x.',
    voice: 'sawtooth',
  },
]

export function createSound(ctx) {
  let ac
  let out
  let sfx
  let hits
  let dst
  let duck
  let muff
  let band
  let wet
  let noise
  let hum
  let air
  let on = saved('sound') !== 'off'
  let songs = saved('music') !== 'off'
  let volume = Math.min(1, Math.max(0, +(saved('volume') ?? 0.8)))
  let step = 0
  let nextAt = 0
  let tune = 0
  let heat = 0
  let energy = 0
  let key = 1
  let chordNow = TUNES[0].chords[0]
  let bus
  let room
  let plan
  let busy = { rank: -1, until: 0 }
  let hush = false
  const heard = {}
  const now = () => ac.currentTime
  const live = () => on && ac && (ac.state === 'running' || !!ctx)
  const vary = (x, by = 0.06) => x * (1 + (Math.random() * 2 - 1) * by)
  const hz = n => 440 * 2 ** ((n - 69) / 12)
  // Everything with a pitch asks the music for its notes, so effects always fit the chord that is playing.
  const root = () => TUNES[key - 1].root
  const note = i => root() + chordNow[0] + chordNow[1][i % 3] + 12 * Math.floor(i / 3)

  function boot() {
    if (ac) return
    ac = ctx || new AudioContext()
    const comp = ac.createDynamicsCompressor()
    comp.threshold.value = -10
    comp.ratio.value = 4
    comp.attack.value = 0.012
    comp.release.value = 0.16 // slow enough to let the crack of a blow through
    const cap = ac.createDynamicsCompressor()
    cap.threshold.value = -3
    cap.knee.value = 0
    cap.ratio.value = 20
    cap.attack.value = 0.001
    cap.release.value = 0.08
    out = ac.createGain()
    out.gain.value = on ? volume : 0
    out.connect(comp).connect(cap).connect(ac.destination)
    sfx = ac.createGain()
    sfx.connect(out)
    dst = sfx
    band = ac.createGain()
    band.gain.value = songs ? 1 : 0
    duck = ac.createGain()
    muff = ac.createBiquadFilter()
    muff.type = 'lowpass'
    muff.frequency.value = 16000
    band.connect(muff).connect(duck).connect(out)
    bus = ac.createGain()
    bus.connect(band)
    // Blows get their own bus with warm overdrive: that is what makes them sound thick instead of thin.
    hits = ac.createGain()
    const drive = ac.createWaveShaper()
    const level = ac.createGain()
    drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.4))
    drive.oversample = '2x'
    level.gain.value = 0.92
    hits.connect(drive).connect(level).connect(out)
    const n = ac.sampleRate * 2
    noise = ac.createBuffer(1, n, ac.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
    const ir = ac.createBuffer(2, ac.sampleRate * 2.2, ac.sampleRate)
    for (let c = 0; c < 2; c++) {
      const x = ir.getChannelData(c)
      let low = 0
      for (let i = 0; i < x.length; i++) {
        low += (Math.random() * 2 - 1 - low) * 0.35
        x[i] = low * (1 - i / x.length) ** 2.6 * 1.6
      }
    } // a dark hall, no hiss in the tail
    const rev = ac.createConvolver()
    rev.buffer = ir
    wet = ac.createGain()
    wet.gain.value = 0.3
    wet.connect(rev).connect(out)
    room = ac.createGain()
    room.gain.value = 0.16
    duck.connect(room).connect(rev) // the music's echo steps back together with the music
    // Ki hum: detuned saws that swell with the auras. Crowd and wind: one soft, dark noise bed.
    const g = ac.createGain()
    const f = ac.createBiquadFilter()
    g.gain.value = 0
    f.type = 'lowpass'
    f.frequency.value = 200
    f.Q.value = 3
    const voices = [1, 1.008, 2].map(k => {
      const o = ac.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = hz(root() - 12) * k
      o.connect(f)
      o.start()
      return [o, k]
    })
    f.connect(g).connect(sfx)
    hum = { g, f, voices }
    const bed = ac.createBufferSource()
    const bf = ac.createBiquadFilter()
    const bg = ac.createGain()
    bed.buffer = noise
    bed.loop = true
    bf.type = 'lowpass'
    bf.frequency.value = 340
    bg.gain.value = 0
    bed.connect(bf).connect(bg).connect(sfx)
    bed.start()
    air = { g: bg, f: bf }
  }
  function env(g, t, v, a, d) {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  }
  function tone(f0, f1, d, { type = 'sine', v = 0.3, at = 0, a = 0.006, echo = 0, lp = 0, to = dst } = {}) {
    const o = ac.createOscillator()
    const g = ac.createGain()
    const t = now() + at
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + a + d)
    env(g, t, v, a, d)
    let n = o
    if (lp) {
      const f = ac.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = lp
      n = o.connect(f)
    }
    n.connect(g)
    g.connect(to)
    if (echo && to !== bus) {
      const e = ac.createGain()
      e.gain.value = echo === true ? 1 : echo
      g.connect(e).connect(wet)
    }
    o.start(t)
    o.stop(t + a + d + 0.05)
  }
  function hiss(f0, f1, d, { type = 'bandpass', q = 1, v = 0.3, at = 0, a = 0.008, echo = false, to = dst } = {}) {
    const s = ac.createBufferSource()
    const f = ac.createBiquadFilter()
    const g = ac.createGain()
    const t = now() + at
    s.buffer = noise
    s.loop = true
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, t)
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + a + d)
    env(g, t, v, a, d)
    s.connect(f).connect(g)
    g.connect(to)
    if (echo && to !== bus) g.connect(wet)
    s.start(t, Math.random())
    s.stop(t + a + d + 0.05)
  }
  const drum = (f, d, v, at = 0, to = dst) => {
    tone(f * 2.1, f, d, { v, at, a: 0.003, to, echo: 0.25 })
    hiss(420, 160, d * 0.35, { type: 'lowpass', v: v * 0.5, at, to })
  }
  const brass = (notes, d, v, at = 0, lp = 1500, to = dst) =>
    notes.forEach((n, i) =>
      [0, 0.06].forEach(c =>
        tone(hz(n + c), hz(n + c), d, {
          type: 'sawtooth',
          v: v / notes.length,
          at: at + i * 0.008,
          a: 0.03,
          lp,
          echo: 0.5,
          to,
        }),
      ),
    )
  /** The music steps back for a blow and, for a heavy one, goes dull as if your ears ring. */
  function dip(h) {
    const t = now()
    const back = 0.16 + h * 0.75
    const g = duck.gain
    const f = muff.frequency
    g.cancelScheduledValues(t)
    g.setValueAtTime(1 - 0.5 - h * 0.38, t)
    g.setValueAtTime(1 - 0.5 - h * 0.38, t + back * 0.4)
    g.linearRampToValueAtTime(1, t + back * 1.5)
    f.cancelScheduledValues(t)
    if (h > 0.35) {
      f.setValueAtTime(420, t)
      f.setValueAtTime(420, t + back * 0.5)
      f.exponentialRampToValueAtTime(16000, t + back * 1.9)
    } else f.setValueAtTime(16000, t)
  }
  // A blow is four layers: a snap you hear first, a body that drops in pitch, a sub you feel, and what the move adds.
  const snap = (x, f = 2300) => {
    const v = x * 1.5
    hiss(vary(f), 700, 0.032, { type: 'bandpass', q: 0.6, v, a: 0.001 })
    hiss(1100, 300, 0.055, { type: 'lowpass', v: v * 0.9, a: 0.001 })
  }
  const FLAVOUR = {
    jab(h) {
      snap(0.5 + h * 0.3, 2600)
    },
    scrap(h) {
      snap(0.55 + h * 0.3, 1700)
      tone(210, 60, 0.12, { type: 'triangle', v: 0.35, a: 0.001 })
    },
    kick(h) {
      snap(0.75, 1900)
      tone(300, 70, 0.1, { type: 'triangle', v: 0.5, a: 0.001 })
      hiss(700, 120, 0.22, { type: 'lowpass', v: 0.55, a: 0.002 })
    },
    jump_kick(h) {
      snap(0.85, 2300)
      tone(380, 60, 0.13, { type: 'triangle', v: 0.5, a: 0.001 })
      hiss(1600, 200, 0.24, { v: 0.4, q: 0.8, a: 0.002 })
    },
    sweep(h) {
      snap(0.7, 1500)
      hiss(1300, 260, 0.2, { v: 0.5, q: 0.9, at: 0.012, a: 0.01 })
      drum(70, 0.14, 0.5, 0.13)
    },
    uppercut(h) {
      snap(1, 2500)
      tone(95, 420, 0.24, { type: 'sawtooth', v: 0.3, a: 0.004, lp: 1300 })
      hiss(420, 2300, 0.26, { v: 0.4, q: 0.8, at: 0.02, a: 0.03, echo: true })
    },
    grab(h) {
      snap(0.6, 1200)
      tone(120, 44, 0.3, { type: 'sawtooth', v: 0.4, a: 0.002, lp: 500 })
      hiss(420, 90, 0.34, { type: 'lowpass', v: 0.7, a: 0.002 })
    },
    cheese_throw(h) {
      for (let i = 0; i < 3; i++) {
        tone(vary(520), 90, 0.15, { type: 'sawtooth', v: 0.4, at: i * 0.06, a: 0.002, lp: 1700, echo: 0.4 })
        hiss(1500, 240, 0.12, { v: 0.5, at: i * 0.06, a: 0.001, q: 0.7 })
      }
    },
    fondue(h) {
      snap(1, 1500)
      tone(180, 24, 1.1, { type: 'sawtooth', v: 0.8, a: 0.002, lp: 700, echo: 0.6 })
      hiss(1500, 60, 1.3, { type: 'lowpass', v: 1, a: 0.002, echo: true })
      for (let i = 0; i < 4; i++) drum(50 + Math.random() * 30, 0.2, 0.5, 0.16 + i * 0.11)
    },
  }
  const bank = {
    /** One landed blow. h is its weight from 0 to 1, so every point of damage is audible. */
    impact({ move, h = 0.3 } = {}) {
      dip(h)
      const k = vary(1, 0.07) * (1.12 - h * 0.32)
      const len = 0.1 + h * 0.2
      ;(FLAVOUR[move] || FLAVOUR.jab)(h)
      tone(250 * k, 48 * k, len, { v: 0.85 + h * 0.5, a: 0.001 })
      tone(82 * k, 27, 0.2 + h * 0.75, { v: 0.45 + h * 0.8, a: 0.003, echo: h > 0.35 ? 0.5 : 0 })
      if (h > 0.35) {
        hiss(900, 55, 0.35 + h * 0.7, { type: 'lowpass', v: 0.4 + h * 0.5, a: 0.003, echo: true })
        for (let i = 0; i < 1 + h * 4; i++)
          drum(48 + Math.random() * 40, 0.13, 0.22 + h * 0.2, 0.16 + Math.random() * 0.4)
      } // the ground answers
    },
    splat({ h = 0.5 } = {}) {
      const k = vary(1, 0.15)
      hiss(1500 * k, 180, 0.1 + h * 0.12, { type: 'lowpass', v: 0.3 + h * 0.25, a: 0.002 })
      tone(260 * k, 70, 0.12 + h * 0.08, { type: 'triangle', v: 0.3 + h * 0.2, a: 0.002 })
    },
    grumble({ h = 0.5 } = {}) {
      for (let i = 0; i < 6; i++) {
        const f = 78 + Math.random() * 46
        tone(f, f * (0.86 + h * 0.2), 0.5, {
          type: 'sawtooth',
          v: 0.02 + h * 0.025,
          a: 0.1,
          lp: 300 + h * 200,
          at: Math.random() * 0.22,
        })
      }
      if (h > 0.9) for (const at of [0, 0.24, 0.48]) tone(74, 44, 0.14, { v: 0.3, a: 0.002, at })
    },
    tap() {
      const k = vary(1, 0.12)
      tone(210 * k, 62, 0.075, { v: 0.6, a: 0.001 })
      hiss(950 * k, 260, 0.05, { type: 'lowpass', v: 0.5, a: 0.002 })
    },
    swing({ h = 0.3, d = 0.18 } = {}) {
      const x = Math.min(0.5, d)
      hiss(vary(240), 700 + h * 1100, x, { v: 0.15 + h * 0.3, q: 1.1, a: x * 0.72 })
      if (h > 0.5) tone(60, 130, x, { type: 'sawtooth', v: 0.12, a: x * 0.8, lp: 420 })
    },
    dash() {
      hiss(260, 2200, 0.24, { v: 0.24, q: 1.1, a: 0.05 })
      tone(110, 330, 0.2, { type: 'triangle', v: 0.08 })
    },
    vanish() {
      tone(vary(880), 220, 0.16, { type: 'triangle', v: 0.09, echo: true })
      hiss(2600, 500, 0.18, { v: 0.12, a: 0.02 })
    },
    block({ h = 0.3 } = {}) {
      dip(0.1)
      snap(0.45, 1400)
      tone(150, 62, 0.16, { v: 0.8, a: 0.001 })
      ;[262, 393, 587].forEach((f, i) =>
        tone(f * (1.1 - h * 0.2), f * 0.8, 0.34 - i * 0.07, {
          type: 'triangle',
          v: 0.3 / (i + 1),
          a: 0.002,
          echo: true,
        }),
      )
    },
    parry() {
      dip(0.6)
      snap(0.9, 2600)
      tone(230, 40, 0.3, { v: 1, a: 0.001 })
      hiss(1200, 90, 0.5, { type: 'lowpass', v: 0.5, a: 0.002, echo: true })
      ;[24, 31, 36]
        .map(n => hz(root() + n))
        .forEach((f, i) => tone(f, f * 0.985, 0.8 - i * 0.15, { v: 0.15 / (1 + i * 0.4), at: i * 0.014, echo: true }))
      tone(150, 40, 0.35, { v: 0.7 })
      hiss(1800, 500, 0.14, { v: 0.25 })
    },
    blast() {
      for (let i = 0; i < 3; i++) {
        tone(vary(620), 130, 0.2, { type: 'triangle', v: 0.15, at: i * 0.055, echo: 0.5 })
        hiss(500, 1600, 0.14, { v: 0.1, at: i * 0.055 })
      }
    },
    charge(d = 1) {
      tone(55, 330, d, { type: 'sawtooth', v: 0.2, a: d * 0.7, lp: 900, echo: true })
      tone(110, 990, d, { v: 0.08, a: d * 0.8, echo: true })
      hiss(140, 1700, d, { v: 0.16, a: d * 0.8 })
    },
    beam(d = 1.1) {
      tone(82, 50, d, { type: 'sawtooth', v: 0.45, a: 0.04, lp: 620, echo: true })
      tone(247, 165, d, { type: 'sawtooth', v: 0.12, a: 0.04, lp: 1200, echo: true })
      hiss(420, 1500, d, { v: 0.5, a: 0.04, q: 0.5, echo: true })
      tone(56, 26, d, { v: 0.85 })
    },
    power() {
      tone(82, 247, 0.7, { type: 'sawtooth', v: 0.22, a: 0.28, lp: 1100, echo: true })
      hiss(200, 1900, 0.7, { v: 0.2, a: 0.25 })
      tone(60, 30, 0.7, { v: 0.6 })
      brass(
        [0, 7, 12].map(n => root() + n),
        0.5,
        0.16,
        0.22,
        1300,
      )
    },
    eat() {
      ;[0, 0.15, 0.3].forEach(t => {
        hiss(620, 260, 0.08, { v: 0.4, at: t, q: 1.5 })
        tone(170, 110, 0.06, { v: 0.2, at: t })
      })
      ;[3, 4, 5, 6]
        .map(i => hz(note(i)))
        .forEach((f, i) => tone(f, f, 0.4, { v: 0.1, at: 0.42 + i * 0.07, echo: true }))
    },
    wall() {
      dip(0.8)
      snap(1, 1300)
      tone(190, 34, 0.3, { v: 1, a: 0.001 })
      tone(85, 22, 1, { v: 1, a: 0.003, echo: true })
      hiss(700, 50, 1.1, { type: 'lowpass', v: 0.9, echo: true })
      for (let i = 0; i < 5; i++) drum(60 + Math.random() * 40, 0.14, 0.3, 0.18 + Math.random() * 0.5)
    },
    thud({ h = 0.3 } = {}) {
      tone(125, 32, 0.22 + h * 0.3, { v: 0.75 + h * 0.5, a: 0.002, echo: 0.4 })
      hiss(620, 80, 0.2 + h * 0.3, { type: 'lowpass', v: 0.6 + h * 0.3, a: 0.002 })
      drum(58, 0.1, 0.14 + h * 0.12, 0.17)
      if (h > 0.5) dip(0.25)
    }, // the second knock is the bounce
    rise() {
      hiss(240, 700, 0.3, { v: 0.1, a: 0.12, q: 1 })
    },
    gate(n = 0) {
      const f = hz(note(3 + n))
      tone(f, f, 0.22, { v: 0.05, a: 0.02, echo: 0.4 })
    },
    // A crowd is many slightly different voices through dark formants.
    boo() {
      for (let i = 0; i < 7; i++) {
        const f = 98 + Math.random() * 70
        tone(f, f * 0.78, 0.85, { type: 'sawtooth', v: 0.06, a: 0.12, lp: 480, at: Math.random() * 0.1, echo: true })
      }
      hiss(300, 230, 0.8, { v: 0.12, q: 3, a: 0.12 })
    },
    cheer() {
      hiss(520, 900, 1.6, { v: 0.24, q: 0.6, a: 0.3, echo: true })
      for (let i = 0; i < 8; i++) {
        const f = 210 + Math.random() * 260
        tone(f, f * 1.2, 0.8, { type: 'triangle', v: 0.035, a: 0.15, at: Math.random() * 0.5, echo: true })
      }
    },
    ooh() {
      for (let i = 0; i < 7; i++) {
        const f = 150 + Math.random() * 110
        tone(f, f * 1.18, 0.9, { type: 'sawtooth', v: 0.035, a: 0.3, lp: 620, at: Math.random() * 0.08, echo: true })
      }
    },
    gong() {
      ;[1, 1.5, 2.4, 3.2, 4.8]
        .map(k => k * hz(root()))
        .forEach((f, i) => tone(f, f * 0.985, 2.8 - i * 0.35, { v: 0.26 / (i + 1), a: 0.01, echo: true }))
      hiss(700, 200, 0.5, { v: 0.12 })
    },
    fight() {
      drum(48, 0.6, 0.9)
      brass(
        [0, 7, 12, 19].map(n => root() + n),
        0.55,
        0.34,
        0.02,
        1900,
      )
    },
    deal() {
      hiss(420, 1100, 0.11, { v: 0.12, a: 0.03 })
      tone(165, 220, 0.09, { type: 'triangle', v: 0.08 })
    },
    ko() {
      dip(1)
      snap(1, 1700)
      tone(260, 30, 0.45, { v: 1.2, a: 0.001 })
      tone(58, 18, 2.2, { v: 1, echo: true })
      hiss(1700, 40, 2.2, { type: 'lowpass', v: 0.9, echo: true })
      brass(
        [-12, -5, 0].map(n => root() + n),
        1.4,
        0.4,
        0.05,
        900,
      )
      ;[0, 0.22, 0.44].forEach(t => drum(44, 0.4, 0.7, 0.5 + t))
    },
    chain() {
      ;[3, 4, 5].forEach((n, i) =>
        tone(hz(note(n)), hz(note(n)), 0.22, { type: 'triangle', v: 0.08, at: i * 0.06, echo: 0.6 }),
      )
    },
    wedge(i = 0) {
      const f = hz(note(3 + i))
      tone(f, f, 0.3, { type: 'triangle', v: 0.13, a: 0.015, echo: true })
    },
    decision() {
      for (let i = 0; i < 8; i++) drum(56, 0.16, 0.14 + i * 0.05, i * 0.17)
      brass(
        [0, 7, 12].map(n => root() + n),
        1,
        0.34,
        1.45,
        1400,
      )
    },
    win() {
      ;[
        [0, 0],
        [0, 0.16],
        [0, 0.32],
        [5, 0.48],
        [4, 0.8],
        [5, 1],
        [12, 1.24],
      ].forEach(([q, t]) => {
        const n = root() + 12 + q
        brass([n, n - 5, n - 12], t > 1 ? 1.6 : 0.26, 0.3, t, 2000)
      })
      ;[0, 0.48, 1.24].forEach(t => drum(48, 0.5, 0.6, t))
    },
    dragon() {
      tone(62, 150, 1.8, { type: 'sawtooth', v: 0.38, a: 0.5, lp: 560, echo: true })
      tone(66, 48, 2, { type: 'sawtooth', v: 0.3, a: 0.3, lp: 420, echo: true })
      hiss(200, 520, 1.9, { v: 0.3, a: 0.5, q: 1.6, echo: true })
    },
  }
  /** Which parts play. It only changes on the first beat of a bar, so parts always enter and leave with the music.
      The meltdown keeps tempo and key: it strips the band down to a pulse and gives one part back with every beat. */
  function arrange(T) {
    if (heat)
      return {
        drum: heat > 3 ? 'x...x...x...x.x.' : heat > 1 ? 'x.....x.x.......' : 'x...............',
        bass:
          heat > 3
            ? T.bass
            : heat > 1
              ? [0, R, 0, R, 0, R, 0, R, 0, R, 0, R, 0, R, 0, R]
              : [0, R, R, R, 0, R, R, R, 0, R, R, R, 0, R, R, R],
        pedal: heat < 4,
        arp: heat === 3,
        lead: heat > 3,
      }
    return {
      drum: energy ? T.drum : 'x.......x.......',
      bass: T.bass,
      arp: energy === 1,
      lead: step % 32 ? !!plan?.lead && energy > 1 : energy > 1,
      push: energy > 2,
    }
  }
  function play16(at) {
    // one sixteenth
    const T = TUNES[tune - 1]
    const i = step % 16
    const len = 60 / T.bpm / 4
    const to = bus
    if (!i || !plan) {
      plan = arrange(T)
      chordNow = plan.pedal ? T.chords[0] : T.chords[(step >> 4) % 4]
    }
    const [shift, chord] = chordNow
    const base = T.root + shift
    const voice = (n, d, o) => tone(hz(n), hz(n), d, { at, to, ...o })
    if (plan.drum[i] === 'x') drum(i % 8 ? 52 : 44, 0.24, i % 8 ? 0.18 : 0.32, at, to)
    if (i === 8 && !plan.pedal) hiss(900, 300, 0.16, { type: 'lowpass', v: plan.push ? 0.2 : 0.14, at, to })
    if (plan.bass[i] != null)
      voice(base - 12 + plan.bass[i], len * 1.7, { type: 'sawtooth', v: 0.14, lp: heat ? 260 + heat * 50 : 380 })
    if (!i)
      chord.forEach((n, k) =>
        voice(base + 12 + n, len * 15, { type: 'triangle', v: 0.032, a: 0.25 + k * 0.02, lp: 900 }),
      )
    if (plan.arp && i % 4 === 2)
      voice(base + 12 + chord[(step >> 2) % 3], len * 2.4, { type: 'triangle', v: 0.05, a: 0.012, lp: 1300 })
    const l = T.lead[step % 32]
    if (plan.lead && l != null)
      voice(T.root + l, len * (T.lead[(step + 1) % 32] == null ? 3.2 : 1.6), {
        type: T.voice,
        v: T.voice === 'sine' ? 0.1 : 0.06,
        a: 0.025,
        lp: 1700,
      })
    step++
  }
  const advance = () => {
    play16(nextAt - now())
    nextAt += 60 / TUNES[tune - 1].bpm / 4
  }
  function music() {
    if (!live() || !tune || !songs) return
    if (nextAt < now()) nextAt = now() + 0.05
    while (nextAt < now() + 0.16) advance()
  }
  /** The countdown is part of the song: the bar starts over exactly on the strike. Answers how many seconds from now that is. */
  function strike(level, first) {
    if (!live() || hush) return 0
    let at = 0
    heat = level
    if (tune && songs) {
      music()
      if (step % 2) advance()
      step = 0
      plan = null
      at = nextAt - now()
    }
    const n = Math.min(4, level)
    const r = root()
    drum(44, 0.75, 1, at)
    brass(
      [-12, -5, 0, ...(n > 1 ? [12] : []), ...(n > 3 ? [19] : [])].map(q => r + q),
      first ? 1.5 : 0.6,
      first ? 0.5 : 0.32 + n * 0.03,
      at,
      first ? 800 : 700 + n * 230,
    )
    if (first) hiss(160, 620, Math.max(0.05, at + 0.1), { v: 0.16, a: Math.max(0.04, at) })
    busy = { rank: 3, until: now() + at + 0.3 }
    wet.gain.setTargetAtTime(0.17, now(), 0.1)
    return at
  }
  if (!ctx) {
    setInterval(music, 60)
    document.addEventListener('visibilitychange', () => ac && (document.hidden ? ac.suspend() : on && ac.resume()))
  }
  return {
    names: Object.keys(bank),
    tunes: TUNES.map(t => t.name),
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
      if (!ctx) await ac.resume()
    },
    async set(v) {
      on = v
      saved('sound', v ? 'on' : 'off')
      if (v) {
        boot()
        await ac.resume()
      }
      if (out) out.gain.setTargetAtTime(v ? volume : 0, now(), 0.03)
    },
    setVolume(v) {
      volume = v
      saved('volume', v)
      if (out && on) out.gain.setTargetAtTime(v, now(), 0.03)
    },
    setMusic(v) {
      songs = v
      saved('music', v ? 'on' : 'off')
      if (band) band.gain.setTargetAtTime(v ? 1 : 0, now(), 0.08)
    },
    /** pan runs from -1 to 1. Two fighters often trigger the same sound on the same beat: once is enough, except for blows that trade. */
    play(name, arg, pan = 0) {
      const id = name === 'impact' ? name + arg?.side : name
      const rank = RANK[name] ?? 0
      if (!live() || hush || now() - (heard[id] ?? -1) < 0.07) return
      const under = now() < busy.until ? busy.rank - rank : -1
      if (under > 1 || (heat && !rank)) return
      heard[id] = now()
      if (under < 0)
        busy = { rank, until: now() + (name === 'impact' ? 0.16 + (arg?.h ?? 0.3) * 0.45 : (RINGS[name] ?? 0)) }
      const p = ac.createStereoPanner()
      const g = ac.createGain()
      g.gain.value = under < 0 ? 1 : under ? 0.4 : 0.6
      p.pan.value = Math.max(-0.7, Math.min(0.7, pan))
      p.connect(g).connect(HEAVY.has(name) ? hits : sfx)
      dst = p
      try {
        bank[name](arg)
      } finally {
        dst = sfx
      }
    },
    strike,
    get hush() {
      return hush
    },
    set hush(v) {
      hush = v
    },
    /** 0 is silence, 1 is both fighters at full power. */
    aura(level) {
      if (live()) {
        hum.g.gain.setTargetAtTime(level * (heat ? 0.035 : 0.07), now(), 0.15)
        hum.f.frequency.setTargetAtTime(150 + level * 520, now(), 0.15)
      }
    },
    /** The room: a low murmur that rises with the excitement of the crowd. */
    crowd(level) {
      if (live()) {
        air.g.gain.setTargetAtTime((0.025 + Math.min(1.5, level) * 0.07) * (heat ? 0.5 : 1), now(), 0.25)
        air.f.frequency.setTargetAtTime(280 + level * 260, now(), 0.25)
      }
    },
    /** 0 stops the music, 1 to 6 is the round. The old tune fades out before the new one starts, so two never overlap. */
    music(round) {
      if (round === tune) return
      const had = tune
      tune = round
      step = 0
      plan = null
      heat = 0
      if (round) {
        key = round
        chordNow = TUNES[round - 1].chords[0]
      }
      if (!ac) return
      const old = bus
      old.gain.setTargetAtTime(0, now(), 0.07)
      setTimeout(() => old.disconnect(), 900)
      bus = ac.createGain()
      bus.connect(band)
      nextAt = now() + (had ? 0.4 : 0.06)
      if (round) hum.voices.forEach(([o, k]) => o.frequency.setTargetAtTime(hz(root() - 12) * k, now(), 0.2))
    },
    /** heat runs from 0 to 5 in the meltdown; energy from 0 to 3 with the drama of the round. */
    heat(level) {
      if (!level && heat && ac) wet.gain.setTargetAtTime(0.3, now(), 0.3)
      heat = level
    },
    energy(level) {
      energy = level
    },
    /** For tests: writes a stretch of a tune into an offline context. */
    render(round, seconds, level = 0) {
      boot()
      tune = key = round
      heat = level
      energy = 2
      for (let at = 0; at < seconds; at += 60 / TUNES[round - 1].bpm / 4) play16(at)
    },
  }
}
