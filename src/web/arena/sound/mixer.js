/** Where all sounds meet: the music, the blows and everything else, with an echo, and two limiters at the end. */
export function createMixer() {
  const mixer = { ac: null, now: () => mixer.ac.currentTime, boot, dip, cut }

  /** The browser allows sound only after a tap, so everything is built then. root: the lowest note of the tune in Hz. */
  function boot({ volume, songs, root }) {
    const ac = new AudioContext()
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
    const out = ac.createGain()
    out.gain.value = volume
    out.connect(comp).connect(cap).connect(ac.destination)
    const sfx = ac.createGain()
    sfx.connect(out)
    const band = ac.createGain()
    band.gain.value = songs ? 1 : 0
    const duck = ac.createGain()
    const muff = ac.createBiquadFilter()
    muff.type = 'lowpass'
    muff.frequency.value = 16000
    band.connect(muff).connect(duck).connect(out)
    const bus = ac.createGain()
    bus.connect(band)
    // Blows get their own bus with warm overdrive: that is what makes them sound thick instead of thin.
    const hits = ac.createGain()
    const drive = ac.createWaveShaper()
    const level = ac.createGain()
    drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.4))
    drive.oversample = '2x'
    level.gain.value = 0.78
    hits.connect(drive).connect(level).connect(out)
    const n = ac.sampleRate * 2
    const noise = ac.createBuffer(1, n, ac.sampleRate)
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
    const wet = ac.createGain()
    wet.gain.value = 0.3
    wet.connect(rev).connect(out)
    const room = ac.createGain()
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
      o.frequency.value = root * k
      o.connect(f)
      o.start()
      return [o, k]
    })
    f.connect(g).connect(sfx)
    const hum = { g, f, voices }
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
    const air = { g: bg, f: bf }
    Object.assign(mixer, { ac, out, sfx, hits, band, bus, duck, muff, wet, noise, hum, air })
    openScene()
  }

  /** The effects of one scene go through doors of their own, so that they can all be stopped at once. */
  function openScene() {
    const { ac, sfx, hits, wet } = mixer
    const door = to => {
      const gain = ac.createGain()
      gain.connect(to)
      return gain
    }
    Object.assign(mixer, { effects: door(sfx), blows: door(hits), echo: door(wet) })
    mixer.to = mixer.effects
  }

  /** Another scene: whatever still sounds or was going to sound fades out at once. */
  function cut() {
    if (!mixer.ac) return
    const old = [mixer.effects, mixer.blows, mixer.echo]
    for (const { gain } of old) gain.setTargetAtTime(0, mixer.now(), 0.03)
    setTimeout(() => old.forEach(door => door.disconnect()), 600)
    openScene()
  }

  /** The music steps back for a blow and, for a heavy one, goes dull as if your ears ring. */
  function dip(h) {
    const { duck, muff } = mixer
    const t = mixer.now()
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

  return mixer
}
