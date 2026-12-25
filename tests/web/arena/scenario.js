// What compare.mjs runs inside the page. Every function is sent there alone, so it may not use anything from outside.

/** Before the page loads: dice with a seed, a clock that only moves by hand, and a sound card that writes a list. */
export function takeControl() {
  const lab = (window.lab = { sounds: [] })
  localStorage.setItem('swiped', 1)

  // three.js asks for random numbers while it loads. They only count from the first call of lab.seed.
  let seed = null
  lab.seed = value => (seed = value)
  Math.random = () => {
    if (seed === null) return 0.37
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  let now = 1000
  let draw = () => {}
  const timers = []
  performance.now = () => now
  window.requestAnimationFrame = next => {
    draw = next
    return 1
  }
  window.setInterval = timer => timers.push(timer)
  window.clearInterval = () => {}

  const plain = value =>
    typeof value === 'number' ? +value.toFixed(5) : /object|function/.test(typeof value) ? '*' : value
  const known = {
    state: 'running',
    sampleRate: 8000,
    length: 8,
    then: undefined,
    getChannelData: () => new Float32Array(8000),
    resume: async () => {},
    [Symbol.toPrimitive]: () => 1,
  }
  const node = name =>
    new Proxy(function () {}, {
      get: (_, key) =>
        key === 'currentTime' ? now / 1000 : key in known ? known[key] : node(`${name}.${String(key)}`),
      set: (_, key, value) => lab.sounds.push(`${name}.${String(key)}=${plain(value)}`),
      apply(_, __, values) {
        lab.sounds.push(`${name}(${values.map(plain)})`)
        return node(name.split('.').at(-1))
      },
      construct: () => node('sound'),
    })
  window.AudioContext = node('AudioContext')

  const hash = text => {
    let h = 2166136261
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
    return h >>> 0
  }
  const small = document.createElement('canvas')
  small.width = 80
  small.height = 60
  const pen = small.getContext('2d', { willReadFrequently: true })

  const log = (lab.log = [])
  /** Writes down everything there is to see and hear. */
  lab.note = name => {
    const arena = window.__arena
    const canvas = document.getElementById('cv')
    const { score, ...state } = arena.state()
    arena.draw()
    const picture = hash(canvas.toDataURL())
    pen.drawImage(canvas, 0, 0, 80, 60)
    log.push({
      name,
      state: JSON.stringify([state, score]),
      joints: hash(JSON.stringify(['a', 'b'].map(arena.joints))),
      page: document.getElementById('arena').outerHTML,
      sound: hash(lab.sounds.join()),
      picture,
      small: btoa(String.fromCharCode(...pen.getImageData(0, 0, 80, 60).data)),
    })
  }
  /** Draws frames of 25 ms. */
  lab.run = frames => {
    for (let i = 0; i < frames; i++) {
      now += 25
      draw(now)
      if (i % 8 === 0) timers.forEach(timer => timer())
    }
  }
}

/** Watches a round from its first beat to the next round. "end" is the finale. */
export function playRound(round) {
  const { seed, run, note, log } = window.lab
  const arena = window.__arena
  seed(7)
  document.querySelector('#spd [data-v="2"]').click()
  document.querySelector(`#jump [data-i="${round}"]`).click()
  for (let second = 0; second < 90; second++) {
    run(40)
    note(`second ${second}`)
    const { ri, phase } = arena.state()
    if (round === 'end' ? second > 10 : ri !== +round || phase === 'end') break
  }
  return log
}

/** Uses every button and key, and opens every card of the rules. */
export function useControls(round) {
  const { seed, run, note, log } = window.lab
  const arena = window.__arena
  const event = { bubbles: true, cancelable: true }
  const click = selector => {
    const at = { clientX: innerWidth / 2, clientY: 300 }
    document.querySelector(selector)?.dispatchEvent(new MouseEvent('click', { ...event, ...at }))
  }
  const press = code => dispatchEvent(new KeyboardEvent('keydown', { ...event, code, key: code }))
  const steps = [
    ...['#nx', '#pv', 'ArrowRight', 'ArrowLeft', 'KeyT', '#nx', 'Space', '#nx', '#pv', '#cv', '#tbt', 'ArrowUp'],
    ...['ArrowDown', '#spd [data-v="0.5"]', '#logb', 'KeyM', '#mus', '#log button[data-b="2"]'],
    ...['#track button[data-b="7"]', '#views [data-v="1"]', '#views [data-v="-1"]', '#views [data-v="0"]'],
    ...['Digit2', '#pv', '#jump [data-i="end"]', '#pv'],
  ]
  seed(5)
  arena.seek(+round, 5, 0.5)
  note('beat 6')
  for (const step of steps) {
    seed(5)
    if (/^[#.]/.test(step)) click(step)
    else press(step)
    run(30)
    note(step)
  }

  arena.seek(+round, 5, 0.5)
  const opened = new Set()
  for (const sign of document.querySelectorAll('#arena [data-t]:not(button, a, input, select)')) {
    const about = JSON.stringify(sign.dataset)
    if (opened.has(about) || !sign.checkVisibility()) continue
    opened.add(about)
    sign.dispatchEvent(new MouseEvent('click', event))
    log.push({ name: `card ${about}`, page: document.querySelector('.tip')?.innerHTML ?? '' })
  }
  return log
}
