import { hz, vary } from './voices.js'

/** Every sound of the fight by its name. Whatever has a pitch asks the band for it, so it always fits the chord that is playing. */
export function createBank({ mixer, voices, band }) {
  const { tone, hiss, drum, brass } = voices
  const { root, note } = band
  const { dip } = mixer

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
      drum(150, 0.09, 0.5, 0.06) // elbow and knee
    },
    kick(h) {
      snap(0.75, 1900)
      tone(300, 70, 0.1, { type: 'triangle', v: 0.5, a: 0.001 })
      hiss(900, 160, 0.22, { type: 'lowpass', v: 0.8, a: 0.002 })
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
      tone(95, 420, 0.24, { type: 'sawtooth', v: 0.5, a: 0.004, lp: 1300 })
      hiss(420, 2300, 0.26, { v: 0.4, q: 0.8, at: 0.02, a: 0.03, echo: true })
    },
    grab(h) {
      snap(0.6, 1200)
      tone(120, 44, 0.3, { type: 'sawtooth', v: 0.4, a: 0.002, lp: 500 })
      hiss(420, 90, 0.34, { type: 'lowpass', v: 0.7, a: 0.002 })
      drum(90, 0.16, 0.6, 0.12) // the second hand
    },
    cheese_throw(h) {
      for (let i = 0; i < 3; i++) {
        tone(vary(520), 90, 0.15, { type: 'sawtooth', v: 0.4, at: i * 0.06, a: 0.002, lp: 1700, echo: 0.4 })
        hiss(1500, 240, 0.12, { v: 0.5, at: i * 0.06, a: 0.001, q: 0.7 })
      }
    },
    fondue(h) {
      snap(0.7, 1500)
      tone(180, 24, 1.1, { type: 'sawtooth', v: 0.55, a: 0.002, lp: 700, echo: 0.6 })
      hiss(1500, 60, 1.3, { type: 'lowpass', v: 0.7, a: 0.002, echo: true })
      for (let i = 0; i < 4; i++) drum(50 + Math.random() * 30, 0.2, 0.5, 0.16 + i * 0.11)
    },
  }
  /** The pitch and the length of the thump under each blow: light ones knock, throws and the beam boom. */
  const BODY = {
    jab: [1.3, 0.8],
    scrap: [1.1, 0.9],
    kick: [0.9, 1],
    jump_kick: [1.5, 1.1],
    sweep: [0.75, 0.8],
    uppercut: [1.7, 1.3],
    grab: [0.6, 1.6],
    cheese_throw: [2, 0.6],
    fondue: [0.5, 2],
  }
  const bank = {
    /** One landed blow. h is its weight from 0 to 1, so every point of damage is audible. */
    impact({ move, h = 0.3 } = {}) {
      dip(h)
      const [pitch, long] = BODY[move] ?? BODY.jab
      const k = vary(1, 0.07) * (1.12 - h * 0.32)
      const len = (0.1 + h * 0.2) * long
      // What tells the moves apart stays out of the overdrive, which would swallow it.
      const blow = mixer.to
      mixer.to = mixer.beside ?? blow
      ;(FLAVOUR[move] || FLAVOUR.jab)(h)
      mixer.to = blow
      tone(250 * k * pitch, 48 * k * pitch, len, { v: 0.85 + h * 0.5, a: 0.001 })
      tone(82 * k * Math.sqrt(pitch), 27, (0.2 + h * 0.75) * long, {
        v: 0.32 + h * 0.6,
        a: 0.003,
        echo: h > 0.35 ? 0.5 : 0,
      })
      if (h > 0.35) {
        hiss(900, 55, 0.35 + h * 0.7, { type: 'lowpass', v: 0.4 + h * 0.5, a: 0.003, echo: true })
        for (let i = 0; i < 1 + h * 4; i++)
          drum(48 + Math.random() * 40, 0.13, 0.22 + h * 0.2, 0.16 + Math.random() * 0.4)
      } // the ground answers
    },
    splat({ h = 0.5 } = {}) {
      const k = vary(1, 0.15)
      hiss(1500 * k, 180, 0.1 + h * 0.12, { type: 'lowpass', v: 0.6 + h * 0.5, a: 0.002 })
      tone(260 * k, 70, 0.12 + h * 0.08, { type: 'triangle', v: 0.6 + h * 0.4, a: 0.002 })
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
        tone(f, f * 0.78, 0.85, { type: 'sawtooth', v: 0.1, a: 0.12, lp: 480, at: Math.random() * 0.1, echo: true })
      }
      hiss(300, 230, 0.8, { v: 0.12, q: 3, a: 0.12 })
    },
    cheer() {
      hiss(520, 900, 1.6, { v: 0.4, q: 0.6, a: 0.3, echo: true })
      for (let i = 0; i < 8; i++) {
        const f = 210 + Math.random() * 260
        tone(f, f * 1.2, 0.8, { type: 'triangle', v: 0.055, a: 0.15, at: Math.random() * 0.5, echo: true })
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
  return bank
}
