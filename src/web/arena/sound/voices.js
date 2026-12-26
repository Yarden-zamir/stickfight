export const hz = n => 440 * 2 ** ((n - 69) / 12)
/** A little different every time, so that nothing sounds like a machine. */
export const vary = (x, by = 0.06) => x * (1 + (Math.random() * 2 - 1) * by)

/** The four instruments that every sound is made of. They play into mixer.to unless told otherwise. */
export function createVoices(mixer) {
  const { now } = mixer

  function env(g, t, v, a, d) {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  }

  function tone(f0, f1, d, { type = 'sine', v = 0.3, at = 0, a = 0.006, echo = 0, lp = 0, to = mixer.to } = {}) {
    const { ac, echo: hall } = mixer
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
    if (echo && to !== mixer.bus) {
      const e = ac.createGain()
      e.gain.value = echo === true ? 1 : echo
      g.connect(e).connect(hall)
    }
    o.start(t)
    o.stop(t + a + d + 0.05)
  }
  function hiss(f0, f1, d, { type = 'bandpass', q = 1, v = 0.3, at = 0, a = 0.008, echo = false, to = mixer.to } = {}) {
    const { ac, echo: hall, noise } = mixer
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
    if (echo && to !== mixer.bus) g.connect(hall)
    s.start(t, Math.random())
    s.stop(t + a + d + 0.05)
  }
  const drum = (f, d, v, at = 0, to = mixer.to) => {
    tone(f * 2.1, f, d, { v, at, a: 0.003, to, echo: 0.25 })
    hiss(420, 160, d * 0.35, { type: 'lowpass', v: v * 0.5, at, to })
  }
  const brass = (notes, d, v, at = 0, lp = 1500, to = mixer.to) =>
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

  return { tone, hiss, drum, brass }
}
