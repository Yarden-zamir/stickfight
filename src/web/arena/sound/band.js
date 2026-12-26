import { R, TUNES } from './tunes.js'
import { hz } from './voices.js'

/** The music: one tune per arena, which gets fuller with the drama of the round. */
export function createBand({ mixer, voices }) {
  const { now } = mixer
  const { tone, hiss, drum, brass } = voices
  let step = 0
  let nextAt = 0
  let tune = 0 // 1 to 6, 0 is silence
  let heat = 0
  let energy = 0
  let key = 1
  let chordNow = TUNES[0].chords[0]
  let plan = null
  const root = () => TUNES[key - 1].root
  const note = i => root() + chordNow[0] + chordNow[1][i % 3] + 12 * Math.floor(i / 3)

  /** Which parts play. It only changes on the first beat of a bar, so parts always enter and leave with the music.
      The meltdown keeps tempo and key: it strips the band down to a pulse and gives one part back with every beat. */
  function arrange(T) {
    if (heat)
      return {
        drum:
          heat > 4
            ? 'x...x.x.x...x.xx'
            : heat > 3
              ? 'x...x...x...x.x.'
              : heat > 1
                ? 'x.....x.x.......'
                : 'x...............',
        bass:
          heat > 3
            ? T.bass
            : heat > 1
              ? [0, R, 0, R, 0, R, 0, R, 0, R, 0, R, 0, R, 0, R]
              : [0, R, R, R, 0, R, R, R, 0, R, R, R, 0, R, R, R],
        pedal: heat < 4,
        arp: heat === 3 || heat > 4,
        lead: heat > 3,
        push: heat > 4,
      }
    return {
      drum: energy ? T.drum : 'x.......x.......',
      bass: T.bass,
      arp: energy === 1 || energy > 2,
      lead: step % 32 ? !!plan?.lead && energy > 1 : energy > 1,
      push: energy > 2,
    }
  }
  function play16(at) {
    // one sixteenth
    const T = TUNES[tune - 1]
    const i = step % 16
    const len = 60 / T.bpm / 4
    const to = mixer.bus
    if (!i || !plan) {
      plan = arrange(T)
      chordNow = plan.pedal ? T.chords[0] : T.chords[(step >> 4) % 4]
    }
    const [shift, chord] = chordNow
    const base = T.root + shift
    const voice = (n, d, o) => tone(hz(n), hz(n), d, { at, to, ...o })
    if (plan.drum[i] === 'x') drum(i % 8 ? 52 : 44, 0.24, i % 8 ? 0.18 : 0.32, at, to)
    if (i === 8 && !plan.pedal) hiss(900, 300, 0.16, { type: 'lowpass', v: plan.push ? 0.26 : 0.14, at, to })
    if (plan.bass[i] != null)
      voice(base - 12 + plan.bass[i], len * 1.7, {
        type: 'sawtooth',
        v: plan.push ? 0.18 : 0.14,
        lp: plan.push ? 620 : heat ? 260 + heat * 50 : 380,
      })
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
  /** Plays what comes next. Called more often than notes begin. */
  function keepPlaying() {
    if (!tune) return
    if (nextAt < now()) nextAt = now() + 0.05
    while (nextAt < now() + 0.16) advance()
  }

  /** The countdown is part of the song: the bar starts over exactly on the strike. Answers how many seconds from now that is. */
  function strike(level, first, songs) {
    let at = 0
    heat = level
    if (tune && songs) {
      keepPlaying()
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
    mixer.wet.gain.setTargetAtTime(0.17, now(), 0.1)
    return at
  }
  /** The old tune fades out before the new one starts, so two never overlap. */
  function play(round) {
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
    const { ac, bus: old, hum } = mixer
    if (!ac) return
    old.gain.setTargetAtTime(0, now(), 0.07)
    setTimeout(() => old.disconnect(), 900)
    mixer.bus = ac.createGain()
    mixer.bus.connect(mixer.band)
    nextAt = now() + (had ? 0.4 : 0.06)
    if (round) hum.voices.forEach(([o, k]) => o.frequency.setTargetAtTime(hz(root() - 12) * k, now(), 0.2))
  }

  /** From 0 to 5 in the meltdown. */
  function setHeat(level) {
    if (!level && heat && mixer.ac) mixer.wet.gain.setTargetAtTime(0.3, now(), 0.3)
    heat = level
  }

  return {
    root,
    note,
    keepPlaying,
    strike,
    play,
    setHeat,
    /** From 0 to 3 with the drama of the round. */
    setEnergy: level => (energy = level),
    heat: () => heat,
  }
}
