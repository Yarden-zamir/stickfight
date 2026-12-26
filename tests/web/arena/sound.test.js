import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

/** A sound card without sound: it keeps time by hand and counts what starts. */
let card
const node = () => {
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    setTargetAtTime(value) {
      this.target = value
    },
    exponentialRampToValueAtTime() {},
    linearRampToValueAtTime() {},
    cancelScheduledValues() {},
  })
  const made = {
    connect: to => to,
    disconnect() {},
    start: () => card.started++,
    stop() {},
  }
  for (const name of ['gain', 'pan', 'frequency', 'Q', 'threshold', 'knee', 'ratio', 'attack', 'release'])
    made[name] = param()
  return made
}
class Card {
  state = 'suspended'
  currentTime = 0
  sampleRate = 100
  started = 0
  destination = node()
  constructor() {
    card = this
  }
  createBuffer(_, length) {
    return { getChannelData: () => new Float32Array(length) }
  }
  async resume() {
    this.state = 'running'
  }
  async suspend() {
    this.state = 'suspended'
  }
}
for (const kind of [
  ...['DynamicsCompressor', 'Gain', 'BiquadFilter', 'WaveShaper', 'Convolver'],
  ...['Oscillator', 'BufferSource', 'StereoPanner'],
])
  Card.prototype['create' + kind] = node

const page = {}
globalThis.AudioContext = Card
globalThis.document = { hidden: false, addEventListener: (name, run) => (page[name] = run) }
const every = globalThis.setInterval
globalThis.setInterval = (...args) => every(...args).unref()
const { createSound } = await import('../../../src/web/arena/sound/index.js')

let sound
beforeEach(async () => {
  document.hidden = false
  sound = createSound()
  await sound.unlock()
  card.currentTime = 1
  card.started = 0
})
const heard = play => {
  const before = card.started
  play()
  return card.started > before
}
const pauseIsOver = () => new Promise(resolve => setTimeout(resolve, 90))

test('the crowd cheers over a fanfare, and small sounds give way to a blow', () => {
  assert.ok(heard(() => sound.play('win')))
  assert.ok(heard(() => sound.play('cheer')))
  assert.ok(!heard(() => sound.play('swing')))
})

test('a new scene does not wait for the sounds of the old one', () => {
  sound.play('ko')
  assert.ok(!heard(() => sound.play('swing')))
  sound.cut()
  assert.ok(heard(() => sound.play('swing')))
})

test('a pause stops the clock of the sound until play, also when the tab comes back or somebody taps', async () => {
  sound.hold(true)
  await pauseIsOver()
  assert.equal(card.state, 'suspended')
  assert.ok(sound.running, 'the button still says that the sound is on')
  assert.ok(!heard(() => sound.play('impact', { move: 'jab' })))
  document.hidden = true
  page.visibilitychange()
  document.hidden = false
  page.visibilitychange()
  await sound.unlock()
  assert.equal(card.state, 'suspended')
  sound.hold(false)
  assert.equal(card.state, 'running')
  assert.ok(heard(() => sound.play('impact', { move: 'jab' })))
})

test('a short pause does not stop the sound after play', async () => {
  sound.hold(true)
  sound.hold(false)
  await pauseIsOver()
  assert.equal(card.state, 'running')
})
