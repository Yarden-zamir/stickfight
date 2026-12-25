// Every sound is synthesised here. No samples, no downloads.
// Rule: nothing short, high and repeated. Rhythm comes from drums below 200 Hz, never from clicks or hi-hats.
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
  let ac, out, sfx, band, wet, noise, hum, air, on = saved('sound') !== 'off', songs = saved('music') !== 'off', volume = Math.min(1, Math.max(0, +(saved('volume') ?? .8))), step = 0, nextAt = 0, tune = 0, heat = 0
  const heard = {}, now = () => ac.currentTime, live = () => on && ac && (ac.state === 'running' || !!ctx), vary = (x, by = .06) => x * (1 + (Math.random() * 2 - 1) * by), hz = n => 440 * 2 ** ((n - 69) / 12)

  function boot() {
    if (ac) return
    ac = ctx || new AudioContext()
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 5; comp.release.value = .18
    out = ac.createGain(); out.gain.value = on ? volume : 0; out.connect(comp).connect(ac.destination)
    sfx = ac.createGain(); sfx.connect(out); band = ac.createGain(); band.gain.value = songs ? 1 : 0; band.connect(out)
    const n = ac.sampleRate * 2; noise = ac.createBuffer(1, n, ac.sampleRate)
    const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
    const ir = ac.createBuffer(2, ac.sampleRate * 2.2, ac.sampleRate)
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let low = 0; for (let i = 0; i < x.length; i++) { low += ((Math.random() * 2 - 1) - low) * .35; x[i] = low * (1 - i / x.length) ** 2.6 * 1.6 } } // a dark hall, no hiss in the tail
    const rev = ac.createConvolver(); rev.buffer = ir; wet = ac.createGain(); wet.gain.value = .3; wet.connect(rev).connect(out)
    // Ki hum: detuned saws that swell with the auras. Crowd and wind: one soft, dark noise bed.
    const g = ac.createGain(), f = ac.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 200; f.Q.value = 3
    ;[55, 55.6, 110.3].forEach(h => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.connect(f); o.start() }); f.connect(g).connect(sfx); hum = { g, f }
    const bed = ac.createBufferSource(), bf = ac.createBiquadFilter(), bg = ac.createGain(); bed.buffer = noise; bed.loop = true; bf.type = 'lowpass'; bf.frequency.value = 340; bg.gain.value = 0; bed.connect(bf).connect(bg).connect(sfx); bed.start(); air = { g: bg, f: bf }
  }
  function env(g, t, v, a, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d) }
  function tone(f0, f1, d, { type = 'sine', v = .3, at = 0, a = .006, echo = 0, lp = 0, to = sfx } = {}) {
    const o = ac.createOscillator(), g = ac.createGain(), t = now() + at
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + a + d); env(g, t, v, a, d)
    let n = o; if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n = o.connect(f) }
    n.connect(g); g.connect(to); if (echo) { const e = ac.createGain(); e.gain.value = echo === true ? 1 : echo; g.connect(e).connect(wet) } o.start(t); o.stop(t + a + d + .05)
  }
  function hiss(f0, f1, d, { type = 'bandpass', q = 1, v = .3, at = 0, a = .008, echo = false, to = sfx } = {}) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = now() + at
    s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + a + d)
    env(g, t, v, a, d); s.connect(f).connect(g); g.connect(to); if (echo) g.connect(wet); s.start(t, Math.random()); s.stop(t + a + d + .05)
  }
  const drum = (f, d, v, at = 0, to = sfx) => { tone(f * 2.1, f, d, { v, at, a: .003, to, echo: .25 }); hiss(420, 160, d * .35, { type: 'lowpass', v: v * .5, at, to }) }
  const brass = (notes, d, v, at = 0, lp = 1500, to = sfx) => notes.forEach((n, i) => [0, .06].forEach(c => tone(hz(n + c), hz(n + c), d, { type: 'sawtooth', v: v / notes.length, at: at + i * .008, a: .03, lp, echo: .5, to })))
  const bank = {
    swing() { hiss(vary(380), vary(1500), .16, { v: .16, q: 1.4, a: .04 }) },
    dash() { hiss(260, 2200, .24, { v: .24, q: 1.1, a: .05 }); tone(110, 330, .2, { type: 'triangle', v: .08 }) },
    vanish() { tone(vary(880), 220, .16, { type: 'triangle', v: .09, echo: true }); hiss(2600, 500, .18, { v: .12, a: .02 }) },
    hit() { const k = vary(1, .1); tone(190 * k, 46, .19, { v: .75 }); hiss(1500 * k, 260, .11, { type: 'lowpass', v: .5 }); tone(420 * k, 110, .07, { type: 'triangle', v: .22 }) },
    smash() { tone(140, 26, .75, { v: 1, echo: true }); tone(92, 38, .4, { type: 'triangle', v: .5 }); hiss(1300, 70, .7, { type: 'lowpass', v: .8, echo: true }); hiss(2600, 400, .12, { type: 'lowpass', v: .4 }); brass([33, 40], .35, .2, .02, 700) },
    block() { tone(330, 262, .3, { type: 'triangle', v: .3, echo: true }); tone(495, 392, .22, { v: .16, echo: true }); hiss(900, 400, .1, { v: .24 }) },
    parry() { [523, 784, 1046].forEach((f, i) => tone(f, f * .985, .8 - i * .15, { v: .15 / (1 + i * .4), at: i * .014, echo: true })); tone(150, 40, .35, { v: .7 }); hiss(1800, 500, .14, { v: .25 }) },
    blast() { for (let i = 0; i < 3; i++) { tone(vary(620), 130, .2, { type: 'triangle', v: .15, at: i * .055, echo: .5 }); hiss(500, 1600, .14, { v: .1, at: i * .055 }) } },
    charge(d = 1) { tone(55, 330, d, { type: 'sawtooth', v: .2, a: d * .7, lp: 900, echo: true }); tone(110, 990, d, { v: .08, a: d * .8, echo: true }); hiss(140, 1700, d, { v: .16, a: d * .8 }) },
    beam(d = 1.1) { tone(82, 50, d, { type: 'sawtooth', v: .45, a: .04, lp: 620, echo: true }); tone(247, 165, d, { type: 'sawtooth', v: .12, a: .04, lp: 1200, echo: true }); hiss(420, 1500, d, { v: .5, a: .04, q: .5, echo: true }); tone(56, 26, d, { v: .85 }) },
    power() { tone(82, 247, .7, { type: 'sawtooth', v: .22, a: .28, lp: 1100, echo: true }); hiss(200, 1900, .7, { v: .2, a: .25 }); tone(60, 30, .7, { v: .6 }); brass([45, 52, 57], .5, .16, .22, 1300) },
    eat() { [0, .15, .3].forEach(t => { hiss(620, 260, .08, { v: .4, at: t, q: 1.5 }); tone(170, 110, .06, { v: .2, at: t }) }); [392, 494, 587, 784].forEach((f, i) => tone(f, f, .4, { v: .1, at: .42 + i * .07, echo: true })) },
    wall() { tone(85, 22, 1, { v: 1, echo: true }); hiss(700, 50, 1.1, { type: 'lowpass', v: .9, echo: true }); for (let i = 0; i < 5; i++) drum(60 + Math.random() * 40, .14, .3, .18 + Math.random() * .5) },
    thud() { tone(105, 34, .3, { v: .8, echo: .4 }); hiss(380, 90, .26, { type: 'lowpass', v: .55 }) },
    rise() { hiss(240, 700, .3, { v: .1, a: .12, q: 1 }) },
    gate(n = 0) { const f = [196, 247, 294, 349][n] || 196; tone(f, f, .2, { v: .07, a: .02, echo: .5 }) },
    // A crowd is many slightly different voices through dark formants.
    boo() { for (let i = 0; i < 7; i++) { const f = 98 + Math.random() * 70; tone(f, f * .78, .85, { type: 'sawtooth', v: .06, a: .12, lp: 480, at: Math.random() * .1, echo: true }) } hiss(300, 230, .8, { v: .12, q: 3, a: .12 }) },
    cheer() { hiss(520, 900, 1.6, { v: .24, q: .6, a: .3, echo: true }); for (let i = 0; i < 8; i++) { const f = 210 + Math.random() * 260; tone(f, f * 1.2, .8, { type: 'triangle', v: .035, a: .15, at: Math.random() * .5, echo: true }) } },
    ooh() { for (let i = 0; i < 7; i++) { const f = 150 + Math.random() * 110; tone(f, f * 1.18, .9, { type: 'sawtooth', v: .035, a: .3, lp: 620, at: Math.random() * .08, echo: true }) } },
    gong() { [82, 123.5, 196, 262, 392].forEach((f, i) => tone(f, f * .985, 2.8 - i * .35, { v: .26 / (i + 1), a: .01, echo: true })); hiss(700, 200, .5, { v: .12 }) },
    fight() { drum(48, .6, .9); brass([45, 52, 57, 64], .55, .34, .02, 1900) },
    deal() { hiss(420, 1100, .11, { v: .12, a: .03 }); tone(165, 220, .09, { type: 'triangle', v: .08 }) },
    ko() { tone(58, 18, 2.2, { v: 1, echo: true }); hiss(1700, 40, 2.2, { type: 'lowpass', v: .9, echo: true }); brass([33, 40, 45], 1.4, .4, .05, 900); [0, .22, .44].forEach(t => drum(44, .4, .7, .5 + t)) },
    chain() { [392, 523, 659].forEach((f, i) => tone(f, f, .22, { type: 'triangle', v: .11, at: i * .06, echo: true })) },
    wedge() { tone(523, 784, .2, { type: 'triangle', v: .13, a: .015, echo: true }) },
    /** Meltdown: a war horn and a roll. The countdown: one deep strike per beat, higher each time. */
    alarm() { brass([33, 40, 45], 1.5, .5, 0, 800); brass([34, 41, 46], 1.1, .45, .75, 1100); for (let i = 0; i < 12; i++) drum(52, .2, .16 + i * .035, i * .11) },
    count(n = 0) { drum(44 + n * 5, .7, 1); brass([33 + n * 2, 40 + n * 2, 45 + n * 2], .55, .36, .02, 900 + n * 260) },
    overtime() { bank.alarm(); brass([57, 60, 64], 1.2, .3, .9, 1700) },
    heartbeat() { drum(46, .2, .6); drum(42, .22, .45, .2) },
    decision() { for (let i = 0; i < 16; i++) drum(56, .16, .12 + i * .03, i * .085); brass([45, 52, 57], 1, .34, 1.45, 1400) },
    win() { [[57, 0], [57, .16], [57, .32], [62, .48], [61, .8], [62, 1], [69, 1.24]].forEach(([n, t]) => brass([n, n - 5, n - 12], t > 1 ? 1.6 : .26, .3, t, 2000)); [0, .48, 1.24].forEach(t => drum(48, .5, .6, t)) },
    dragon() { tone(62, 150, 1.8, { type: 'sawtooth', v: .38, a: .5, lp: 560, echo: true }); tone(66, 48, 2, { type: 'sawtooth', v: .3, a: .3, lp: 420, echo: true }); hiss(200, 520, 1.9, { v: .3, a: .5, q: 1.6, echo: true }) },
  }
  /** One sixteenth of the tune. Layers join over the bars; the meltdown adds a drum on every eighth and lifts the key. */
  function play16(at) {
    const T = TUNES[tune - 1], i = step % 16, bar = (step >> 4) % 4, part = (step >> 6) % 4, len = 60 / tempo() / 4, up = heat ? 2 : 0, root = T.root + up, [shift, chord] = T.chords[bar], to = band
    if (T.drum[i] === 'x') drum(i % 8 ? 52 : 44, .24, i % 8 ? .2 : .32, at, to)
    if (heat && i % 2 === 0) drum(66, .11, .13 + heat * .03, at, to)
    if (i === 8 || heat && i === 12) hiss(900, 300, .16, { type: 'lowpass', v: .16, at, to, echo: true })
    if (T.bass[i] != null) tone(hz(root - 12 + shift + T.bass[i]), hz(root - 12 + shift + T.bass[i]), len * 1.7, { type: 'sawtooth', v: .15, at, lp: 380, to })
    if (i === 0) chord.forEach((n, k) => tone(hz(root + 12 + shift + n), hz(root + 12 + shift + n), len * 15, { type: 'triangle', v: .035, at: at + k * .02, a: .25, lp: 900, echo: .6, to }))
    if (part > 0 && i % 4 === 2) tone(hz(root + 12 + shift + chord[(step >> 2) % 3]), hz(root + 12 + shift + chord[(step >> 2) % 3]), len * 2.4, { type: 'triangle', v: .045, at, a: .012, lp: 1300, echo: .5, to })
    const l = T.lead[step % 32]; if (part > 1 && l != null) tone(hz(root + l), hz(root + l), len * (T.lead[(step + 1) % 32] == null ? 3.2 : 1.6), { type: T.voice, v: T.voice === 'sine' ? .1 : .06, at, a: .025, lp: 1700, echo: .8, to })
    step++
  }
  const tempo = () => TUNES[tune - 1].bpm * (1 + heat * .04)
  function music() { if (!live() || !tune || !songs) return; if (nextAt < now()) nextAt = now() + .06; while (nextAt < now() + .25) { play16(nextAt - now()); nextAt += 60 / tempo() / 4 } }
  if (!ctx) { setInterval(music, 60); document.addEventListener('visibilitychange', () => ac && (document.hidden ? ac.suspend() : on && ac.resume())) }
  return {
    names: Object.keys(bank), tunes: TUNES.map(t => t.name),
    get on() { return on }, get running() { return !!live() }, get songs() { return songs }, get volume() { return volume },
    async unlock() { if (!on) return; boot(); if (!ctx) await ac.resume() },
    async set(v) { on = v; saved('sound', v ? 'on' : 'off'); if (v) { boot(); await ac.resume() } if (out) out.gain.setTargetAtTime(v ? volume : 0, now(), .03) },
    setVolume(v) { volume = v; saved('volume', v); if (out && on) out.gain.setTargetAtTime(v, now(), .03) },
    setMusic(v) { songs = v; saved('music', v ? 'on' : 'off'); if (band) band.gain.setTargetAtTime(v ? 1 : 0, now(), .08) },
    play(name, arg) { if (!live() || now() - (heard[name] ?? -1) < .07) return; heard[name] = now(); bank[name](arg) }, // two fighters, one sound
    /** 0 is silence, 1 is both fighters at full power. */
    aura(level) { if (live()) { hum.g.gain.setTargetAtTime(level * .09, now(), .15); hum.f.frequency.setTargetAtTime(150 + level * 520, now(), .15) } },
    /** The room: a low murmur that rises with the excitement of the crowd. */
    crowd(level) { if (live()) { air.g.gain.setTargetAtTime(.025 + Math.min(1.5, level) * .07, now(), .25); air.f.frequency.setTargetAtTime(280 + level * 260, now(), .25) } },
    /** 0 stops the music, 1 to 6 is the round. heat runs from 0 to 4 in the meltdown. */
    music(round) { if (round !== tune) { step = 0; heat = 0 } tune = round }, heat(level) { heat = level },
    /** For tests: writes a stretch of a tune into an offline context. */
    render(round, seconds, level = 0) { boot(); tune = round; heat = level; for (let at = 0; at < seconds; at += 60 / tempo() / 4) play16(at) },
  }
}
