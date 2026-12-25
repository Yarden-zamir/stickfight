// Every sound is synthesised here. No samples, no downloads.
// Browsers that block site data throw on any storage access. Then sound just starts on.
const saved = v => { try { return v ? localStorage.setItem('sound', v) : localStorage.getItem('sound') } catch { return null } }

export function createSound() {
  let ac, out, wet, noise, hum, on = saved() !== 'off', beat = 0, nextAt = 0, tune = null; const heard = {}
  const now = () => ac.currentTime, live = () => on && ac && ac.state === 'running'

  function boot() {
    if (ac) return
    ac = new AudioContext()
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6
    out = ac.createGain(); out.gain.value = on ? .8 : 0; out.connect(comp).connect(ac.destination)
    const n = ac.sampleRate * 2; noise = ac.createBuffer(1, n, ac.sampleRate)
    const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
    const ir = ac.createBuffer(2, ac.sampleRate * 1.8, ac.sampleRate)
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 3 }
    const rev = ac.createConvolver(); rev.buffer = ir; wet = ac.createGain(); wet.gain.value = .28; wet.connect(rev).connect(out)
    // Ki hum: two detuned saws that swell with the auras on screen.
    const g = ac.createGain(), f = ac.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 240; f.Q.value = 6
    const os = [55, 55.7, 110.4].map(h => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.connect(f); o.start(); return o })
    f.connect(g).connect(out); hum = { g, f, os }
  }
  function env(g, t, v, a, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d) }
  function tone(f0, f1, d, { type = 'sine', v = .3, at = 0, a = .004, echo = false, lp = 0 } = {}) {
    const o = ac.createOscillator(), g = ac.createGain(), t = now() + at
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + a + d); env(g, t, v, a, d)
    let n = o; if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n = o.connect(f) }
    n.connect(g); g.connect(out); if (echo) g.connect(wet); o.start(t); o.stop(t + a + d + .05)
  }
  function hiss(f0, f1, d, { type = 'bandpass', q = 1, v = .3, at = 0, a = .004, echo = false } = {}) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = now() + at
    s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + a + d)
    env(g, t, v, a, d); s.connect(f).connect(g); g.connect(out); if (echo) g.connect(wet); s.start(t, Math.random()); s.stop(t + a + d + .05)
  }
  const bank = {
    swing() { hiss(500, 2600, .13, { v: .16, q: 2 }) },
    dash() { hiss(400, 5000, .2, { v: .22, q: 1.5 }); tone(200, 900, .16, { type: 'triangle', v: .06 }) },
    vanish() { tone(2400, 500, .09, { type: 'square', v: .06, echo: true }); hiss(7000, 1500, .1, { v: .2 }) },
    hit() { tone(210, 48, .16, { v: .6 }); hiss(2600, 500, .08, { v: .45 }); tone(900, 180, .05, { type: 'square', v: .12 }) },
    smash() { tone(150, 28, .55, { v: .95, echo: true }); hiss(1800, 90, .5, { type: 'lowpass', v: .7, echo: true }); hiss(5200, 900, .09, { v: .5 }); tone(700, 90, .1, { type: 'sawtooth', v: .2 }) },
    block() { tone(700, 520, .16, { type: 'triangle', v: .22, echo: true }); hiss(3000, 1500, .06, { v: .25 }) },
    parry() { [1320, 1980, 2790].forEach((f, i) => tone(f, f * .96, .5, { v: .13, at: i * .012, echo: true })); hiss(8000, 3000, .1, { v: .3 }); tone(160, 45, .25, { v: .5 }) },
    blast() { tone(1300, 170, .24, { type: 'sawtooth', v: .13, lp: 2400, echo: true }); hiss(900, 3800, .18, { v: .16 }) },
    charge(d = 1) { tone(70, 420, d, { type: 'sawtooth', v: .2, a: d * .7, lp: 1300, echo: true }); tone(140, 1700, d, { v: .07, a: d * .8 }); hiss(200, 3200, d, { v: .13, a: d * .8 }) },
    beam(d = 1.1) { tone(95, 58, d, { type: 'sawtooth', v: .42, a: .03, lp: 900, echo: true }); tone(420, 230, d, { type: 'square', v: .07, a: .02, echo: true }); hiss(700, 2600, d, { v: .45, a: .02, q: .6, echo: true }); tone(60, 26, d, { v: .8 }) },
    power() { tone(90, 380, .55, { type: 'sawtooth', v: .2, a: .2, lp: 1600, echo: true }); hiss(300, 4200, .55, { v: .2, a: .15 }); tone(65, 30, .6, { v: .6 }) },
    zap() { for (let i = 0; i < 4; i++) hiss(3000 + Math.random() * 5000, 1500, .03, { v: .16, at: i * .045 + Math.random() * .02 }) },
    eat() { [0, .11, .22].forEach(t => hiss(1500, 600, .05, { v: .35, at: t, q: 3 })); [660, 880, 1320].forEach((f, i) => tone(f, f, .2, { v: .1, at: .28 + i * .07, echo: true })) },
    wall() { tone(95, 24, .8, { v: .9, echo: true }); hiss(900, 60, .9, { type: 'lowpass', v: .8, echo: true }); for (let i = 0; i < 6; i++) hiss(700, 300, .05, { v: .2, at: .15 + Math.random() * .5, q: 3 }) },
    // A crowd "boo": several slightly different voices through two vowel formants.
    boo() { for (let i = 0; i < 6; i++) { const f = 105 + Math.random() * 75; tone(f, f * .8, .75, { type: 'sawtooth', v: .055, a: .09, lp: 520, at: Math.random() * .08, echo: true }) } hiss(330, 260, .7, { v: .1, q: 4, a: .1 }) },
    cheer() { hiss(900, 1500, 1.3, { v: .2, q: .7, a: .2, echo: true }); for (let i = 0; i < 6; i++) { const f = 380 + Math.random() * 420; tone(f, f * 1.25, .6, { type: 'triangle', v: .03, a: .1, at: Math.random() * .4, echo: true }) } },
    gong() { [98, 147.3, 233, 311, 466].forEach((f, i) => tone(f, f * .985, 2.2 - i * .3, { v: .24 / (i + 1), echo: true })); hiss(2400, 500, .3, { v: .12 }) },
    fight() { tone(130, 40, .5, { v: .8, echo: true }); [220, 330, 440].forEach(f => tone(f, f, .35, { type: 'sawtooth', v: .1, lp: 2600, echo: true })) },
    ko() { tone(60, 18, 1.8, { v: 1, echo: true }); hiss(3000, 60, 1.8, { type: 'lowpass', v: .8, echo: true }); tone(1600, 60, 1.1, { type: 'sawtooth', v: .1, echo: true }) },
    chain() { [523, 784, 1175].forEach((f, i) => tone(f, f * 1.02, .12, { type: 'square', v: .07, at: i * .05, echo: true })) },
    tick(n = 0) { tone(n ? 620 + n * 190 : 330, n ? 760 + n * 190 : 240, .07, { type: 'triangle', v: .12 }) },
    wedge() { tone(880, 1760, .12, { type: 'triangle', v: .16, echo: true }) },
    win() { [[523, 0], [523, .13], [523, .26], [698, .39], [622, .72], [698, .9], [1046, 1.1]].forEach(([f, t]) => { tone(f, f, t > 1 ? 1.2 : .22, { type: 'sawtooth', v: .13, at: t, lp: 3000, echo: true }); tone(f / 2, f / 2, t > 1 ? 1.2 : .22, { type: 'square', v: .07, at: t, lp: 1500 }) }) },
    dragon() { tone(70, 160, 1.5, { type: 'sawtooth', v: .35, a: .4, lp: 700, echo: true }); tone(74, 52, 1.8, { type: 'sawtooth', v: .3, a: .3, lp: 500, echo: true }); hiss(240, 700, 1.6, { v: .3, a: .4, q: 2, echo: true }) },
  }
  // Battle loop: driving bass, drums and a rising lead. Scheduled a little ahead of the clock.
  const BASS = [0, 0, 12, 0, 0, 10, 0, 7, 0, 0, 12, 0, 3, 5, 7, 10], ROOT = [0, 0, -4, -2], LEAD = [12, 0, 15, 0, 17, 0, 19, 17, 0, 15, 0, 12, 10, 0, 12, 0]
  function music() {
    if (!live() || !tune) return
    const len = 60 / (148 + tune * 4) / 4
    if (nextAt < now()) nextAt = now() + .05
    while (nextAt < now() + .2) {
      const i = beat % 16, bar = (beat >> 4) % 4, at = nextAt - now(), hz = n => 55 * 2 ** ((n + ROOT[bar] + (tune > 3 ? 2 : 0)) / 12)
      tone(hz(BASS[i]), hz(BASS[i]), len * .9, { type: 'sawtooth', v: .075, at, lp: 620 })
      if (i % 4 === 0) tone(130, 38, .13, { v: .24, at })
      if (i % 8 === 4) hiss(1900, 900, .1, { v: .11, at })
      if (i % 2) hiss(9000, 8000, .025, { type: 'highpass', v: .035, at })
      if (tune > 1 && LEAD[i] && (beat >> 6) % 2) tone(hz(LEAD[i] + 12), hz(LEAD[i] + 12), len * 1.6, { type: 'square', v: .022, at, lp: 2400, echo: true })
      beat++; nextAt += len
    }
  }
  setInterval(music, 60)
  document.addEventListener('visibilitychange', () => ac && (document.hidden ? ac.suspend() : on && ac.resume()))
  return {
    names: Object.keys(bank),
    get on() { return on }, get running() { return !!live() },
    async unlock() { if (!on) return; boot(); await ac.resume() },
    async set(v) { on = v; saved(v ? 'on' : 'off'); if (v) { boot(); await ac.resume() } if (out) out.gain.setTargetAtTime(v ? .8 : 0, now(), .03) },
    play(name, arg) { // Two fighters often trigger the same sound on the same beat: once is enough.
      if (!live() || now() - (heard[name] ?? -1) < (name === 'tick' ? .02 : .06)) return; heard[name] = now(); bank[name](arg) },
    /** 0 is silence, 1 is both fighters at full power. */
    aura(level) { if (live()) { hum.g.gain.setTargetAtTime(level * .1, now(), .1); hum.f.frequency.setTargetAtTime(180 + level * 900, now(), .1) } },
    /** 0 stops the music, 1 to 6 is the round. */
    music(round) { tune = round },
  }
}
