// Every sound is synthesised here. No samples, no downloads.
// Rule: nothing short, high and repeated. Rhythm comes from drums below 200 Hz, never from clicks or hi-hats.
// Who may be heard over whom. While a sound rings, one rank below is played softly and anything lower stays silent.
const RANK = { ko: 5, win: 4, decision: 4, impact: 3, parry: 3, wall: 3, beam: 3, tap: 2, block: 2, thud: 2, power: 2, boo: 2, splat: 2, grumble: 1, charge: 2, fight: 2, gong: 2, eat: 2, dragon: 2, swing: 1, dash: 1, blast: 1, vanish: 1, cheer: 1, ooh: 1 }
const RINGS = { ko: 1.5, win: 2, decision: 1.6, parry: .45, wall: .6, beam: .7, block: .15, thud: .15, power: .5, boo: .5, eat: .5, gong: .4, fight: .4 }
const HEAVY = new Set(['impact', 'tap', 'block', 'parry', 'wall', 'thud', 'ko'])
const saved = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v) } catch { return null } } // storage can be blocked

// One tune per arena. Notes are semitones from the root; a chord is [root, third, fifth].
const m = [0, 3, 7], M = [0, 4, 7], R = null
const TUNES = [
  { name: 'Cellar March', bpm: 112, root: 45, chords: [[0, m], [-4, M], [-2, M], [-5, m]], bass: [0, R, R, 0, R, R, 7, R, 0, R, R, 0, 5, R, 7, R], lead: [12, R, R, 15, R, 14, R, R, 12, R, 10, R, 7, R, R, R, 12, R, R, 15, R, 17, R, R, 19, R, 17, R, 15, R, 14, R], drum: 'x..x..x.x..x..x.', voice: 'triangle' },
  { name: 'Neon Rooftop', bpm: 126, root: 42, chords: [[0, m], [3, M], [-2, M], [-4, M]], bass: [0, R, 0, R, 12, R, 0, R, 0, R, 0, R, 10, R, 7, R], lead: [19, R, 17, R, 15, R, R, R, 14, R, 15, R, 17, R, R, R, 19, R, 22, R, 24, R, R, R, 22, R, 19, R, 17, R, R, R], drum: 'x...x...x...x.x.', voice: 'sawtooth' },
  { name: 'Dojo Dawn', bpm: 96, root: 50, chords: [[0, m], [-2, M], [-4, M], [-2, M]], bass: [0, R, R, R, R, R, 0, R, R, R, 7, R, R, R, R, R], lead: [12, R, R, R, 13, R, 12, R, 8, R, R, R, 7, R, R, R, 5, R, 7, R, 8, R, R, R, 12, R, 8, R, 7, R, R, R], drum: 'x.....x.x...x...', voice: 'sine' },
  { name: 'Mouse Hole Groove', bpm: 118, root: 47, chords: [[0, M], [5, M], [-3, m], [7, M]], bass: [0, R, R, 4, R, R, 7, R, 9, R, R, 7, R, R, 4, R], lead: [12, R, 14, R, 16, R, R, 19, R, R, 16, R, 14, R, 12, R, 9, R, 12, R, 14, R, R, 16, R, R, 14, R, 12, R, R, R], drum: 'x..x....x..x..x.', voice: 'triangle' },
  { name: 'Cheese Moon', bpm: 88, root: 41, chords: [[0, M], [2, M], [-3, m], [5, M]], bass: [0, R, R, R, R, R, R, R, 7, R, R, R, R, R, R, R], lead: [19, R, R, R, 18, R, R, R, 14, R, R, R, R, R, R, R, 16, R, R, R, 12, R, R, R, 11, R, R, R, R, R, R, R], drum: 'x.......x.....x.', voice: 'sine' },
  { name: 'Fondue Volcano', bpm: 138, root: 40, chords: [[0, m], [1, M], [-2, M], [1, M]], bass: [0, 0, R, 0, 0, R, 1, R, 0, 0, R, 0, 3, R, 1, R], lead: [12, R, 13, R, 15, R, 13, R, 12, R, R, R, 10, R, 12, R, 19, R, 18, R, 15, R, 13, R, 12, R, R, R, R, R, R, R], drum: 'x.x...x.x.x...x.', voice: 'sawtooth' }]

export function createSound(ctx) {
  let ac, out, sfx, hits, dst, duck, muff, band, wet, noise, hum, air, on = saved('sound') !== 'off', songs = saved('music') !== 'off', volume = Math.min(1, Math.max(0, +(saved('volume') ?? .8))), step = 0, nextAt = 0, tune = 0, heat = 0, energy = 0, key = 1, chordNow = TUNES[0].chords[0], bus, room, plan, busy = { rank: -1, until: 0 }, hush = false
  const heard = {}, now = () => ac.currentTime, live = () => on && ac && (ac.state === 'running' || !!ctx), vary = (x, by = .06) => x * (1 + (Math.random() * 2 - 1) * by), hz = n => 440 * 2 ** ((n - 69) / 12)
  // Everything with a pitch asks the music for its notes, so effects always fit the chord that is playing.
  const root = () => TUNES[key - 1].root, note = i => root() + chordNow[0] + chordNow[1][i % 3] + 12 * Math.floor(i / 3)

  function boot() {
    if (ac) return
    ac = ctx || new AudioContext()
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = .012; comp.release.value = .16 // slow enough to let the crack of a blow through
    const cap = ac.createDynamicsCompressor(); cap.threshold.value = -3; cap.knee.value = 0; cap.ratio.value = 20; cap.attack.value = .001; cap.release.value = .08
    out = ac.createGain(); out.gain.value = on ? volume : 0; out.connect(comp).connect(cap).connect(ac.destination)
    sfx = ac.createGain(); sfx.connect(out); dst = sfx; band = ac.createGain(); band.gain.value = songs ? 1 : 0
    duck = ac.createGain(); muff = ac.createBiquadFilter(); muff.type = 'lowpass'; muff.frequency.value = 16000; band.connect(muff).connect(duck).connect(out); bus = ac.createGain(); bus.connect(band)
    // Blows get their own bus with warm overdrive: that is what makes them sound thick instead of thin.
    hits = ac.createGain(); const drive = ac.createWaveShaper(), level = ac.createGain(); drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.4)); drive.oversample = '2x'; level.gain.value = .92; hits.connect(drive).connect(level).connect(out)
    const n = ac.sampleRate * 2; noise = ac.createBuffer(1, n, ac.sampleRate)
    const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
    const ir = ac.createBuffer(2, ac.sampleRate * 2.2, ac.sampleRate)
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let low = 0; for (let i = 0; i < x.length; i++) { low += ((Math.random() * 2 - 1) - low) * .35; x[i] = low * (1 - i / x.length) ** 2.6 * 1.6 } } // a dark hall, no hiss in the tail
    const rev = ac.createConvolver(); rev.buffer = ir; wet = ac.createGain(); wet.gain.value = .3; wet.connect(rev).connect(out); room = ac.createGain(); room.gain.value = .16; duck.connect(room).connect(rev) // the music's echo steps back together with the music
    // Ki hum: detuned saws that swell with the auras. Crowd and wind: one soft, dark noise bed.
    const g = ac.createGain(), f = ac.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 200; f.Q.value = 3
    ;const voices = [1, 1.008, 2].map(k => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(root() - 12) * k; o.connect(f); o.start(); return [o, k] }); f.connect(g).connect(sfx); hum = { g, f, voices }
    const bed = ac.createBufferSource(), bf = ac.createBiquadFilter(), bg = ac.createGain(); bed.buffer = noise; bed.loop = true; bf.type = 'lowpass'; bf.frequency.value = 340; bg.gain.value = 0; bed.connect(bf).connect(bg).connect(sfx); bed.start(); air = { g: bg, f: bf }
  }
  function env(g, t, v, a, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d) }
  function tone(f0, f1, d, { type = 'sine', v = .3, at = 0, a = .006, echo = 0, lp = 0, to = dst } = {}) {
    const o = ac.createOscillator(), g = ac.createGain(), t = now() + at
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + a + d); env(g, t, v, a, d)
    let n = o; if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n = o.connect(f) }
    n.connect(g); g.connect(to); if (echo && to !== bus) { const e = ac.createGain(); e.gain.value = echo === true ? 1 : echo; g.connect(e).connect(wet) } o.start(t); o.stop(t + a + d + .05)
  }
  function hiss(f0, f1, d, { type = 'bandpass', q = 1, v = .3, at = 0, a = .008, echo = false, to = dst } = {}) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = now() + at
    s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + a + d)
    env(g, t, v, a, d); s.connect(f).connect(g); g.connect(to); if (echo && to !== bus) g.connect(wet); s.start(t, Math.random()); s.stop(t + a + d + .05)
  }
  const drum = (f, d, v, at = 0, to = dst) => { tone(f * 2.1, f, d, { v, at, a: .003, to, echo: .25 }); hiss(420, 160, d * .35, { type: 'lowpass', v: v * .5, at, to }) }
  const brass = (notes, d, v, at = 0, lp = 1500, to = dst) => notes.forEach((n, i) => [0, .06].forEach(c => tone(hz(n + c), hz(n + c), d, { type: 'sawtooth', v: v / notes.length, at: at + i * .008, a: .03, lp, echo: .5, to })))
  /** The music steps back for a blow and, for a heavy one, goes dull as if your ears ring. */
  function dip(h) {
    const t = now(), back = .16 + h * .75, g = duck.gain, f = muff.frequency; g.cancelScheduledValues(t); g.setValueAtTime(1 - .5 - h * .38, t); g.setValueAtTime(1 - .5 - h * .38, t + back * .4); g.linearRampToValueAtTime(1, t + back * 1.5)
    f.cancelScheduledValues(t); if (h > .35) { f.setValueAtTime(420, t); f.setValueAtTime(420, t + back * .5); f.exponentialRampToValueAtTime(16000, t + back * 1.9) } else f.setValueAtTime(16000, t)
  }
  // A blow is four layers: a snap you hear first, a body that drops in pitch, a sub you feel, and what the move adds.
  const snap = (x, f = 2300) => { const v = x * 1.5; hiss(vary(f), 700, .032, { type: 'bandpass', q: .6, v, a: .001 }); hiss(1100, 300, .055, { type: 'lowpass', v: v * .9, a: .001 }) }
  const FLAVOUR = {
    jab(h) { snap(.5 + h * .3, 2600) },
    scrap(h) { snap(.55 + h * .3, 1700); tone(210, 60, .12, { type: 'triangle', v: .35, a: .001 }) },
    kick(h) { snap(.75, 1900); tone(300, 70, .1, { type: 'triangle', v: .5, a: .001 }); hiss(700, 120, .22, { type: 'lowpass', v: .55, a: .002 }) },
    jump_kick(h) { snap(.85, 2300); tone(380, 60, .13, { type: 'triangle', v: .5, a: .001 }); hiss(1600, 200, .24, { v: .4, q: .8, a: .002 }) },
    sweep(h) { snap(.7, 1500); hiss(1300, 260, .2, { v: .5, q: .9, at: .012, a: .01 }); drum(70, .14, .5, .13) },
    uppercut(h) { snap(1, 2500); tone(95, 420, .24, { type: 'sawtooth', v: .3, a: .004, lp: 1300 }); hiss(420, 2300, .26, { v: .4, q: .8, at: .02, a: .03, echo: true }) },
    grab(h) { snap(.6, 1200); tone(120, 44, .3, { type: 'sawtooth', v: .4, a: .002, lp: 500 }); hiss(420, 90, .34, { type: 'lowpass', v: .7, a: .002 }) },
    cheese_throw(h) { for (let i = 0; i < 3; i++) { tone(vary(520), 90, .15, { type: 'sawtooth', v: .4, at: i * .06, a: .002, lp: 1700, echo: .4 }); hiss(1500, 240, .12, { v: .5, at: i * .06, a: .001, q: .7 }) } },
    fondue(h) { snap(1, 1500); tone(180, 24, 1.1, { type: 'sawtooth', v: .8, a: .002, lp: 700, echo: .6 }); hiss(1500, 60, 1.3, { type: 'lowpass', v: 1, a: .002, echo: true }); for (let i = 0; i < 4; i++) drum(50 + Math.random() * 30, .2, .5, .16 + i * .11) },
  }
  const bank = {
    /** One landed blow. h is its weight from 0 to 1, so every point of damage is audible. */
    impact({ move, h = .3 } = {}) {
      dip(h); const k = vary(1, .07) * (1.12 - h * .32), len = .1 + h * .2; (FLAVOUR[move] || FLAVOUR.jab)(h)
      tone(250 * k, 48 * k, len, { v: .85 + h * .5, a: .001 }); tone(82 * k, 27, .2 + h * .75, { v: .45 + h * .8, a: .003, echo: h > .35 ? .5 : 0 })
      if (h > .35) { hiss(900, 55, .35 + h * .7, { type: 'lowpass', v: .4 + h * .5, a: .003, echo: true }); for (let i = 0; i < 1 + h * 4; i++) drum(48 + Math.random() * 40, .13, .22 + h * .2, .16 + Math.random() * .4) } // the ground answers
    },
    splat({ h = .5 } = {}) { const k = vary(1, .15); hiss(1500 * k, 180, .1 + h * .12, { type: 'lowpass', v: .3 + h * .25, a: .002 }); tone(260 * k, 70, .12 + h * .08, { type: 'triangle', v: .3 + h * .2, a: .002 }) },
    grumble({ h = .5 } = {}) { for (let i = 0; i < 6; i++) { const f = 78 + Math.random() * 46; tone(f, f * (.86 + h * .2), .5, { type: 'sawtooth', v: .02 + h * .025, a: .1, lp: 300 + h * 200, at: Math.random() * .22 }) } if (h > .9) for (const at of [0, .24, .48]) tone(74, 44, .14, { v: .3, a: .002, at }) },
    tap() { const k = vary(1, .12); tone(210 * k, 62, .075, { v: .6, a: .001 }); hiss(950 * k, 260, .05, { type: 'lowpass', v: .5, a: .002 }) },
    swing({ h = .3, d = .18 } = {}) { const x = Math.min(.5, d); hiss(vary(240), 700 + h * 1100, x, { v: .15 + h * .3, q: 1.1, a: x * .72 }); if (h > .5) tone(60, 130, x, { type: 'sawtooth', v: .12, a: x * .8, lp: 420 }) },
    dash() { hiss(260, 2200, .24, { v: .24, q: 1.1, a: .05 }); tone(110, 330, .2, { type: 'triangle', v: .08 }) },
    vanish() { tone(vary(880), 220, .16, { type: 'triangle', v: .09, echo: true }); hiss(2600, 500, .18, { v: .12, a: .02 }) },
    block({ h = .3 } = {}) { dip(.1); snap(.45, 1400); tone(150, 62, .16, { v: .8, a: .001 }); [262, 393, 587].forEach((f, i) => tone(f * (1.1 - h * .2), f * .8, .34 - i * .07, { type: 'triangle', v: .3 / (i + 1), a: .002, echo: true })) },
    parry() { dip(.6); snap(.9, 2600); tone(230, 40, .3, { v: 1, a: .001 }); hiss(1200, 90, .5, { type: 'lowpass', v: .5, a: .002, echo: true }); [24, 31, 36].map(n => hz(root() + n)).forEach((f, i) => tone(f, f * .985, .8 - i * .15, { v: .15 / (1 + i * .4), at: i * .014, echo: true })); tone(150, 40, .35, { v: .7 }); hiss(1800, 500, .14, { v: .25 }) },
    blast() { for (let i = 0; i < 3; i++) { tone(vary(620), 130, .2, { type: 'triangle', v: .15, at: i * .055, echo: .5 }); hiss(500, 1600, .14, { v: .1, at: i * .055 }) } },
    charge(d = 1) { tone(55, 330, d, { type: 'sawtooth', v: .2, a: d * .7, lp: 900, echo: true }); tone(110, 990, d, { v: .08, a: d * .8, echo: true }); hiss(140, 1700, d, { v: .16, a: d * .8 }) },
    beam(d = 1.1) { tone(82, 50, d, { type: 'sawtooth', v: .45, a: .04, lp: 620, echo: true }); tone(247, 165, d, { type: 'sawtooth', v: .12, a: .04, lp: 1200, echo: true }); hiss(420, 1500, d, { v: .5, a: .04, q: .5, echo: true }); tone(56, 26, d, { v: .85 }) },
    power() { tone(82, 247, .7, { type: 'sawtooth', v: .22, a: .28, lp: 1100, echo: true }); hiss(200, 1900, .7, { v: .2, a: .25 }); tone(60, 30, .7, { v: .6 }); brass([0, 7, 12].map(n => root() + n), .5, .16, .22, 1300) },
    eat() { [0, .15, .3].forEach(t => { hiss(620, 260, .08, { v: .4, at: t, q: 1.5 }); tone(170, 110, .06, { v: .2, at: t }) }); [3, 4, 5, 6].map(i => hz(note(i))).forEach((f, i) => tone(f, f, .4, { v: .1, at: .42 + i * .07, echo: true })) },
    wall() { dip(.8); snap(1, 1300); tone(190, 34, .3, { v: 1, a: .001 }); tone(85, 22, 1, { v: 1, a: .003, echo: true }); hiss(700, 50, 1.1, { type: 'lowpass', v: .9, echo: true }); for (let i = 0; i < 5; i++) drum(60 + Math.random() * 40, .14, .3, .18 + Math.random() * .5) },
    thud({ h = .3 } = {}) { tone(125, 32, .22 + h * .3, { v: .75 + h * .5, a: .002, echo: .4 }); hiss(620, 80, .2 + h * .3, { type: 'lowpass', v: .6 + h * .3, a: .002 }); drum(58, .1, .14 + h * .12, .17); if (h > .5) dip(.25) }, // the second knock is the bounce
    rise() { hiss(240, 700, .3, { v: .1, a: .12, q: 1 }) },
    gate(n = 0) { const f = hz(note(3 + n)); tone(f, f, .22, { v: .05, a: .02, echo: .4 }) },
    // A crowd is many slightly different voices through dark formants.
    boo() { for (let i = 0; i < 7; i++) { const f = 98 + Math.random() * 70; tone(f, f * .78, .85, { type: 'sawtooth', v: .06, a: .12, lp: 480, at: Math.random() * .1, echo: true }) } hiss(300, 230, .8, { v: .12, q: 3, a: .12 }) },
    cheer() { hiss(520, 900, 1.6, { v: .24, q: .6, a: .3, echo: true }); for (let i = 0; i < 8; i++) { const f = 210 + Math.random() * 260; tone(f, f * 1.2, .8, { type: 'triangle', v: .035, a: .15, at: Math.random() * .5, echo: true }) } },
    ooh() { for (let i = 0; i < 7; i++) { const f = 150 + Math.random() * 110; tone(f, f * 1.18, .9, { type: 'sawtooth', v: .035, a: .3, lp: 620, at: Math.random() * .08, echo: true }) } },
    gong() { [1, 1.5, 2.4, 3.2, 4.8].map(k => k * hz(root())).forEach((f, i) => tone(f, f * .985, 2.8 - i * .35, { v: .26 / (i + 1), a: .01, echo: true })); hiss(700, 200, .5, { v: .12 }) },
    fight() { drum(48, .6, .9); brass([0, 7, 12, 19].map(n => root() + n), .55, .34, .02, 1900) },
    deal() { hiss(420, 1100, .11, { v: .12, a: .03 }); tone(165, 220, .09, { type: 'triangle', v: .08 }) },
    ko() { dip(1); snap(1, 1700); tone(260, 30, .45, { v: 1.2, a: .001 }); tone(58, 18, 2.2, { v: 1, echo: true }); hiss(1700, 40, 2.2, { type: 'lowpass', v: .9, echo: true }); brass([-12, -5, 0].map(n => root() + n), 1.4, .4, .05, 900); [0, .22, .44].forEach(t => drum(44, .4, .7, .5 + t)) },
    chain() { [3, 4, 5].forEach((n, i) => tone(hz(note(n)), hz(note(n)), .22, { type: 'triangle', v: .08, at: i * .06, echo: .6 })) },
    wedge(i = 0) { const f = hz(note(3 + i)); tone(f, f, .3, { type: 'triangle', v: .13, a: .015, echo: true }) },
    decision() { for (let i = 0; i < 8; i++) drum(56, .16, .14 + i * .05, i * .17); brass([0, 7, 12].map(n => root() + n), 1, .34, 1.45, 1400) },
    win() { [[0, 0], [0, .16], [0, .32], [5, .48], [4, .8], [5, 1], [12, 1.24]].forEach(([q, t]) => { const n = root() + 12 + q; brass([n, n - 5, n - 12], t > 1 ? 1.6 : .26, .3, t, 2000) }); [0, .48, 1.24].forEach(t => drum(48, .5, .6, t)) },
    dragon() { tone(62, 150, 1.8, { type: 'sawtooth', v: .38, a: .5, lp: 560, echo: true }); tone(66, 48, 2, { type: 'sawtooth', v: .3, a: .3, lp: 420, echo: true }); hiss(200, 520, 1.9, { v: .3, a: .5, q: 1.6, echo: true }) },
  }
  /** Which parts play. It only changes on the first beat of a bar, so parts always enter and leave with the music.
      The meltdown keeps tempo and key: it strips the band down to a pulse and gives one part back with every beat. */
  function arrange(T) {
    if (heat) return { drum: heat > 3 ? 'x...x...x...x.x.' : heat > 1 ? 'x.....x.x.......' : 'x...............', bass: heat > 3 ? T.bass : heat > 1 ? [0, R, 0, R, 0, R, 0, R, 0, R, 0, R, 0, R, 0, R] : [0, R, R, R, 0, R, R, R, 0, R, R, R, 0, R, R, R], pedal: heat < 4, arp: heat === 3, lead: heat > 3 }
    return { drum: energy ? T.drum : 'x.......x.......', bass: T.bass, arp: energy === 1, lead: step % 32 ? !!plan?.lead && energy > 1 : energy > 1, push: energy > 2 }
  }
  function play16(at) { // one sixteenth
    const T = TUNES[tune - 1], i = step % 16, len = 60 / T.bpm / 4, to = bus; if (!i || !plan) { plan = arrange(T); chordNow = plan.pedal ? T.chords[0] : T.chords[(step >> 4) % 4] }
    const [shift, chord] = chordNow, base = T.root + shift, voice = (n, d, o) => tone(hz(n), hz(n), d, { at, to, ...o })
    if (plan.drum[i] === 'x') drum(i % 8 ? 52 : 44, .24, i % 8 ? .18 : .32, at, to)
    if (i === 8 && !plan.pedal) hiss(900, 300, .16, { type: 'lowpass', v: plan.push ? .2 : .14, at, to })
    if (plan.bass[i] != null) voice(base - 12 + plan.bass[i], len * 1.7, { type: 'sawtooth', v: .14, lp: heat ? 260 + heat * 50 : 380 })
    if (!i) chord.forEach((n, k) => voice(base + 12 + n, len * 15, { type: 'triangle', v: .032, a: .25 + k * .02, lp: 900 }))
    if (plan.arp && i % 4 === 2) voice(base + 12 + chord[(step >> 2) % 3], len * 2.4, { type: 'triangle', v: .05, a: .012, lp: 1300 })
    const l = T.lead[step % 32]; if (plan.lead && l != null) voice(T.root + l, len * (T.lead[(step + 1) % 32] == null ? 3.2 : 1.6), { type: T.voice, v: T.voice === 'sine' ? .1 : .06, a: .025, lp: 1700 })
    step++
  }
  const advance = () => { play16(nextAt - now()); nextAt += 60 / TUNES[tune - 1].bpm / 4 }
  function music() { if (!live() || !tune || !songs) return; if (nextAt < now()) nextAt = now() + .05; while (nextAt < now() + .16) advance() }
  /** The countdown is part of the song: the bar starts over exactly on the strike. Answers how many seconds from now that is. */
  function strike(level, first) {
    if (!live() || hush) return 0; let at = 0; heat = level; if (tune && songs) { music(); if (step % 2) advance(); step = 0; plan = null; at = nextAt - now() }
    const n = Math.min(4, level), r = root(); drum(44, .75, 1, at); brass([-12, -5, 0, ...(n > 1 ? [12] : []), ...(n > 3 ? [19] : [])].map(q => r + q), first ? 1.5 : .6, first ? .5 : .32 + n * .03, at, first ? 800 : 700 + n * 230); if (first) hiss(160, 620, Math.max(.05, at + .1), { v: .16, a: Math.max(.04, at) })
    busy = { rank: 3, until: now() + at + .3 }; wet.gain.setTargetAtTime(.17, now(), .1); return at
  }
  if (!ctx) { setInterval(music, 60); document.addEventListener('visibilitychange', () => ac && (document.hidden ? ac.suspend() : on && ac.resume())) }
  return {
    names: Object.keys(bank), tunes: TUNES.map(t => t.name),
    get on() { return on }, get running() { return !!live() }, get songs() { return songs }, get volume() { return volume },
    async unlock() { if (!on) return; boot(); if (!ctx) await ac.resume() },
    async set(v) { on = v; saved('sound', v ? 'on' : 'off'); if (v) { boot(); await ac.resume() } if (out) out.gain.setTargetAtTime(v ? volume : 0, now(), .03) },
    setVolume(v) { volume = v; saved('volume', v); if (out && on) out.gain.setTargetAtTime(v, now(), .03) },
    setMusic(v) { songs = v; saved('music', v ? 'on' : 'off'); if (band) band.gain.setTargetAtTime(v ? 1 : 0, now(), .08) },
    /** pan runs from -1 to 1. Two fighters often trigger the same sound on the same beat: once is enough, except for blows that trade. */
    play(name, arg, pan = 0) {
      const id = name === 'impact' ? name + arg?.side : name, rank = RANK[name] ?? 0; if (!live() || hush || now() - (heard[id] ?? -1) < .07) return
      const under = now() < busy.until ? busy.rank - rank : -1; if (under > 1 || heat && !rank) return; heard[id] = now()
      if (under < 0) busy = { rank, until: now() + (name === 'impact' ? .16 + (arg?.h ?? .3) * .45 : RINGS[name] ?? 0) }
      const p = ac.createStereoPanner(), g = ac.createGain(); g.gain.value = under < 0 ? 1 : under ? .4 : .6; p.pan.value = Math.max(-.7, Math.min(.7, pan)); p.connect(g).connect(HEAVY.has(name) ? hits : sfx); dst = p; try { bank[name](arg) } finally { dst = sfx }
    },
    strike, get hush() { return hush }, set hush(v) { hush = v },
    /** 0 is silence, 1 is both fighters at full power. */
    aura(level) { if (live()) { hum.g.gain.setTargetAtTime(level * (heat ? .035 : .07), now(), .15); hum.f.frequency.setTargetAtTime(150 + level * 520, now(), .15) } },
    /** The room: a low murmur that rises with the excitement of the crowd. */
    crowd(level) { if (live()) { air.g.gain.setTargetAtTime((.025 + Math.min(1.5, level) * .07) * (heat ? .5 : 1), now(), .25); air.f.frequency.setTargetAtTime(280 + level * 260, now(), .25) } },
    /** 0 stops the music, 1 to 6 is the round. The old tune fades out before the new one starts, so two never overlap. */
    music(round) {
      if (round === tune) return; const had = tune; tune = round; step = 0; plan = null; heat = 0; if (round) { key = round; chordNow = TUNES[round - 1].chords[0] } if (!ac) return
      const old = bus; old.gain.setTargetAtTime(0, now(), .07); setTimeout(() => old.disconnect(), 900); bus = ac.createGain(); bus.connect(band); nextAt = now() + (had ? .4 : .06); if (round) hum.voices.forEach(([o, k]) => o.frequency.setTargetAtTime(hz(root() - 12) * k, now(), .2))
    },
    /** heat runs from 0 to 5 in the meltdown; energy from 0 to 3 with the drama of the round. */
    heat(level) { if (!level && heat && ac) wet.gain.setTargetAtTime(.3, now(), .3); heat = level }, energy(level) { energy = level },
    /** For tests: writes a stretch of a tune into an offline context. */
    render(round, seconds, level = 0) { boot(); tune = key = round; heat = level; energy = 2; for (let at = 0; at < seconds; at += 60 / TUNES[round - 1].bpm / 4) play16(at) },
  }
}
