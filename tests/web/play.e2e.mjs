// Plays the game through the real page in a hidden Chrome: a whole match against the bot with taps on a phone, one
// with the keyboard alone, a match between two browsers, and a check that everything can be read and pressed.
//
//   npm run test:browser                                   builds the site and serves it by itself
//   npm run test:browser -- keyboard                       only the stories with this word in the name
//   BASE=http://127.0.0.1:8787 npm run test:browser        a running site. The match of two then uses its real collection
//
// Needs Chrome or Chromium in one of the usual places, or CHROME_PATH. SHOTS=/some/folder keeps pictures. Without it,
// only a story that fails leaves some, in test-failures. AT_ONCE=1 plays one story after the other.
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import puppeteer from 'puppeteer-core'
import { improvise } from '../../src/engine/index.js'
import { createPractice } from '../../src/game/practice.js'
import { serve } from './serve.mjs'

const CHROMES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
]
/**
 * A machine without a graphics card, like the one that runs CI, draws the arena in software, which takes seconds for one
 * picture. The stories are about the page, so there the arena runs without drawing. Elsewhere it is the real thing.
 */
const BLIND = process.platform !== 'darwin' || !!process.env.CI
/** Four stories share the computer with whatever else runs on it. Waiting longer costs nothing unless a story fails. */
const patience = seconds => seconds * 3000
const AT_ONCE = Number(process.env.AT_ONCE) || 4
const FAILURES = process.env.SHOTS ?? 'test-failures'

/** Runs in the page before its own scripts: a WebGL that accepts everything and does nothing. */
function drawNothing() {
  const real = HTMLCanvasElement.prototype.getContext
  const constants = WebGL2RenderingContext
  const values = {
    [constants.VERSION]: 'WebGL 2.0',
    [constants.SHADING_LANGUAGE_VERSION]: 'WebGL GLSL ES 3.00',
    [constants.SCISSOR_BOX]: [0, 0, 1, 1],
    [constants.VIEWPORT]: [0, 0, 1, 1],
  }
  const none = [constants.ACTIVE_UNIFORMS, constants.ACTIVE_ATTRIBUTES, constants.ACTIVE_UNIFORM_BLOCKS]
  const answers = {
    getParameter: name => values[name] ?? 4096,
    getProgramParameter: (_, name) => (none.includes(name) ? 0 : true),
    getShaderParameter: () => true,
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getContextAttributes: () => ({}),
    getSupportedExtensions: () => [],
    getExtension: () => null,
    getProgramInfoLog: () => '',
    getShaderInfoLog: () => '',
    getError: () => 0,
    checkFramebufferStatus: () => constants.FRAMEBUFFER_COMPLETE,
    isContextLost: () => false,
  }
  const blind = canvas =>
    new Proxy(
      { canvas, drawingBufferWidth: 1, drawingBufferHeight: 1, drawingBufferColorSpace: 'srgb' },
      { get: (own, name) => own[name] ?? answers[name] ?? constants[name] ?? (() => ({})) },
    )
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    if (!kind.startsWith('webgl')) return real.call(this, kind, ...rest)
    return (this.blind ??= blind(this))
  }
}
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const DESK = { width: 1280, height: 900 }

const site = process.env.BASE ? null : await serve()
const base = process.env.BASE ?? site.origin
const browser = await puppeteer.launch({
  executablePath: findChrome(),
  headless: 'new',
  args: ['--mute-audio', ...(BLIND ? [] : ['--use-angle=metal', '--enable-gpu'])],
})
function findChrome() {
  const found = CHROMES.find(path => path && existsSync(path))
  if (!found) throw Error('no Chrome found: name it with CHROME_PATH')
  return found
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

/** A page of its own person: nothing is shared with the other pages. */
const cast = new AsyncLocalStorage() // the visitors of the story that is running

/** Waits until a button stays where it is: a page that still moves would get the tap in another place. */
const settled = element =>
  element.evaluate(
    node =>
      new Promise(resolve => {
        setTimeout(resolve, 1000) // some things never stop moving
        let last = ''
        const look = () => {
          const { x, y } = node.getBoundingClientRect()
          if (last === `${x} ${y}`) return resolve()
          last = `${x} ${y}`
          requestAnimationFrame(look)
        }
        look()
      }),
  )

/** `wide` brings letters as wide as those of some other systems, where a line breaks earlier than on this one. */
async function visitor(name, { wide, ...view }) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  page.setDefaultTimeout(patience(30))
  if (BLIND) await page.evaluateOnNewDocument(drawNothing)
  if (wide)
    await page.evaluateOnNewDocument(() =>
      addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style')
        style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important }'
        document.head.append(style)
      }),
    )
  await page.setViewport(view)
  const errors = []
  // An error on the page ends its story at once instead of after a timeout.
  const broken = new Promise((_, reject) => {
    page.on('pageerror', reject)
    page.on(
      'console',
      message => /did not load|Failed to fetch dynamically/.test(message.text()) && reject(Error(message.text())),
    )
    page.on(
      'response',
      answer =>
        answer.status() >= 400 &&
        /\.(js|css)$/.test(answer.url()) &&
        reject(Error(`${answer.status()} ${answer.url()}`)),
    )
  })
  broken.catch(() => {})
  page.on('pageerror', error => errors.push(error.message))
  page.on(
    'console',
    message => message.type() === 'error' && !/404/.test(message.text()) && errors.push(message.text()),
  )
  // A hidden tab gets no frames, and pages of one browser take turns being hidden.
  await (await page.createCDPSession()).send('Emulation.setFocusEmulationEnabled', { enabled: true })
  /** The tap before may still be drawing the page anew. Then the button is another one now, and nothing was pressed. */
  const press = async (selector, tries = 3) => {
    const element = await page.waitForSelector(selector, { visible: true, timeout: patience(8) })
    try {
      await element.scrollIntoView()
      await settled(element)
      await (view.hasTouch ? element.tap() : element.click())
    } catch (error) {
      if (tries === 1 || !/detached/.test(error.message)) throw error
      await press(selector, tries - 1)
    }
  }
  const self = {
    name,
    page,
    errors,
    press,
    text: selector => page.$eval(selector, element => element.textContent),
    shot: label => process.env.SHOTS && page.screenshot({ path: join(process.env.SHOTS, `${name}-${label}.png`) }),
    async lobby(query = '') {
      await page.goto(`${base}/${query}`)
      await page.waitForFunction(
        () => document.querySelector('#pn')?.value && document.querySelector('#prompt').textContent,
      )
    },
    /** A button that leads to another page. */
    go: selector => Promise.all([page.waitForNavigation({ timeout: patience(8) }), press(selector)]),
    round: round =>
      Promise.race([
        broken,
        page.waitForFunction(
          n =>
            document.querySelector('.b-top h2')?.textContent.startsWith(`Round ${n} `) &&
            document.querySelector('#play')?.dataset.phase === 'choose' &&
            !document.querySelector('#play').hidden,
          { timeout: patience(12) },
          round,
        ),
      ]),
    /** The first board while nobody has come yet. */
    alone: () =>
      Promise.race([
        broken,
        page.waitForSelector('#play[data-phase="waiting"] .b-head', { visible: true, timeout: patience(12) }),
      ]),
    /** Opens a menu of ours and picks one of its options. */
    async choose(selector, value) {
      await press(selector.startsWith('#') ? `${selector} button` : selector)
      await press(`.options:popover-open [data-pick="${value}"]`)
      await page.waitForFunction(() => !document.querySelector('.options:popover-open'))
    },
    /** A finger that rests on something asks what it is. */
    async hold(selector) {
      const element = await page.waitForSelector(selector, { visible: true })
      await element.scrollIntoView()
      const box = await element.boundingBox()
      await page.touchscreen.touchStart(box.x + box.width / 2, box.y + box.height / 2)
      await page.waitForSelector('.tip')
      await page.touchscreen.touchEnd()
      await pause(800)
    },
    async skip() {
      await press('[data-skip]')
    },
  }
  self.broken = broken
  cast.getStore().push(self)
  return self
}

/** What a test against nobody says: what happened, and never that it was a win. */
const STILL = /^(They fall on beat|\d+ damage in|You)/

const HANDS = [
  ['jump_kick', 'uppercut', 'gate', 'kick', 'sweep'],
  ['sweep', 'grab', 'cheese_throw'],
  ['block', 'jab', 'gate', 'grab'],
  ['fondue', 'dash', 'uppercut'],
  ['nibble', 'charge', 'grab'],
  ['parry', 'kick', 'sidestep'],
]

/** Lays one card like a thumb does: the cell with the plus, or any cell when the pipes lead nowhere new. */
async function layByTap(who, kind) {
  const cell = (await who.page.$('.host .cell.hint')) ? '.host .cell.hint' : '.host .cell:not(.mine):not(.pick)'
  await who.press(cell)
  if (kind === 'gate') {
    await who.press('[data-take="gate"]')
    await who.press('dialog.sentence [data-hand]')
    return who.page.waitForSelector('.b-panel [data-ask]')
  }
  // On a phone the hand shows one kind of card at a time.
  const group = await who.page.$eval(`.tile[data-take="${kind}"]`, tile => tile.closest('.fan').dataset.fan)
  if (await who.page.$eval('.kinds', kinds => kinds.offsetParent !== null)) await who.press(`[data-group="${group}"]`)
  await who.press(`.tile[data-take="${kind}"]`)
  await who.page.waitForSelector('.b-panel [data-act="back"]')
}

/** Plays bot matches with random cards until one ends with level wedges. The page then opens that very match. */
async function levelMatch() {
  for (let seed = 1; ; seed++) {
    let state = seed * 7919
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647
    const store = new Map()
    const practice = createPractice({
      random,
      store: {
        get: async key => structuredClone(store.get(key)),
        set: async (key, value) => store.set(key, structuredClone(value)),
        delete: async key => store.delete(key),
      },
    })
    const id = await practice.start({ name: 'Level Lee', color: '#ff4d6d' })
    let match = await practice.sync(id)
    while (match.status === 'live') match = await practice.lock(id, improvise(match.boards.a, match.round, random))
    if (match.winner && match.a.cheese === match.b.cheese) return { id, game: store.get(id) }
  }
}

/** Everything visible that is too small to read or to press, cut off sideways, or has no name. */
const audit = touch =>
  `(${(touch => {
    const bad = []
    const roots = [...document.querySelectorAll('#lobby, #play, .strip, dialog')].filter(
      root => root.getClientRects().length,
    )
    for (const root of roots) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      while (walk.nextNode()) {
        const element = walk.currentNode.parentElement
        if (
          !walk.currentNode.data.trim() ||
          !element.getClientRects().length ||
          element.closest('svg, option, [aria-hidden]')
        )
          continue
        const size = parseFloat(getComputedStyle(element).fontSize)
        if (size < 14) bad.push(`text ${size}px: ${walk.currentNode.data.trim().slice(0, 30)}`)
      }
      for (const element of root.querySelectorAll('button, a, input, select, textarea, summary, [role=button]')) {
        const box = element.getBoundingClientRect()
        if (!box.width || element.matches('.notes button')) continue
        if (touch && (box.width < 43.5 || box.height < 43.5))
          bad.push(`target ${Math.round(box.width)}x${Math.round(box.height)}: ${element.outerHTML.slice(0, 80)}`)
        const name =
          element.getAttribute('aria-label') ||
          element.textContent.trim() ||
          element.closest('label')?.textContent.trim()
        if (!name) bad.push(`no name: ${element.outerHTML.slice(0, 80)}`)
      }
    }
    const wide = document.documentElement.scrollWidth - innerWidth
    if (wide > 0) bad.push(`page is ${wide}px too wide`)
    return [...new Set(bad)]
  }).toString()})(${touch})`
const check = async (who, where, touch) => assert.deepEqual(await who.page.evaluate(audit(touch)), [], where)

/** Everything that a small phone has to show at once. */
async function smallPhone(more) {
  const who = await visitor(more.wide ? 'small-wide' : 'small', { ...PHONE, width: 360, height: 640, ...more })
  await who.lobby()
  await who.go('#bot')
  await who.round(1)
  /** A finger can reach it: it is on the screen, and nothing lies over its middle. */
  const free = selector =>
    who.page.$eval(selector, each => {
      const box = each.getBoundingClientRect()
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      return box.bottom <= innerHeight && box.right <= innerWidth && each.contains(document.elementFromPoint(x, y))
    })
  const jab = '.tile[data-take="jab"]'
  assert.ok(await free(jab), 'the hand')
  assert.ok(await free('[data-act="lock"]'), 'the button to lock')
  const cut = await who.page.$$eval('.acts button', all =>
    all.filter(each => each.scrollWidth > each.clientWidth + 1).map(each => each.textContent),
  )
  assert.deepEqual(cut, [], 'no word on a button is cut')
  const box = await (await who.page.$(jab)).boundingBox()
  await who.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await who.page.waitForSelector('.host .cell.mine')
  assert.ok(await free('[data-way="out"][data-go="down"]'), 'the pipe of the card')
  assert.ok(await free('[data-way="miss"][data-go="down"]'), 'the pipe for a miss')
  assert.ok(await free('[data-act="back"]'), 'take back')
  await check(who, 'a card on a small phone', true)
  await who.shot('card')
  await who.press('[data-act="try"]')
  await who.page.waitForSelector('body.previewing .beats')
  for (const each of ['[data-beat="2"]', '[data-foe="jab"]', '[data-act="step"]']) assert.ok(await free(each), each)
  await check(who, 'a test on a small phone', true)
  await who.shot('test')
  await who.press('.shut')
  assert.equal(await who.page.$('.beats'), null)
  assert.match(await who.text('.status'), /^3 cards left/, 'back to what comes next')
  await who.press('[data-take="gate"]')
  await who.press('dialog.sentence [data-use]')
  await who.page.waitForSelector('.b-panel .ask')
  for (const each of ['[data-way="0"][data-go="down"]', '[data-way="else"][data-go="down"]'])
    assert.ok(await free(each), each)
  const gate = '.host .cell.mine .cd.gate'
  assert.match(await who.page.$eval(`${gate} .w0`, row => row.innerText), /close/, 'the question in a word')
  const spare = await who.page.$eval(`${gate} .w0 .slim .cond`, word => {
    const letters = document.createRange()
    letters.selectNodeContents(word)
    const card = word.closest('.gate')
    const edge = parseFloat(getComputedStyle(card).borderRightWidth)
    return card.getBoundingClientRect().right - edge - letters.getBoundingClientRect().right
  })
  assert.ok(spare >= 0, `the word is cut by ${-spare} px`)
  await who.shot('gate')
  await who.press('[data-act="try"]')
  await who.page.waitForSelector('body.previewing .beats')
  const [fight, board] = await who.page.evaluate(() =>
    ['#player', '.host > .pipes'].map(each => document.querySelector(each).getBoundingClientRect().toJSON()),
  )
  assert.ok(board.height > 120 && board.top >= fight.bottom, 'the board stays in sight during a test')
  for (const each of ['[data-foe="jab"]', '[data-act="step"]']) assert.ok(await free(each), each)
  await who.shot('test-gate')
  return who
}

const stories = {
  async 'a whole match against the bot, with taps on a phone'() {
    const who = await visitor('phone', PHONE)
    await who.lobby()
    await check(who, 'lobby', true)
    await who.shot('lobby')
    await who.go('#bot')
    const address = who.page.url()
    for (const [i, hand] of HANDS.entries()) {
      const round = i + 1
      await who.round(round)
      assert.equal(await who.page.$$eval('.host .cell.mine', cells => cells.length), 0)
      if (round === 2) {
        await who.press('.host .cell.old')
        assert.match(await who.text('.b-head h3'), /is locked/)
        for (const [selector, words] of [
          ['.host .cell.old .cd', /Locked since round 1/],
          ['.tile[data-take="jab"]', /fastest attack/],
          ['.gate0', /costs no beat and no card/],
        ]) {
          await who.hold(selector)
          assert.match(await who.text('.tip'), words)
          await who.press('.tip .bk')
        }
        assert.match(await who.text('[data-tab="last"]'), /^Round 1: (won|lost|draw)$/)
        for (const tab of ['rival', 'last']) {
          await who.press(`[data-tab="${tab}"]`)
          await check(who, tab, true)
          await who.shot(tab)
        }
        assert.ok((await who.page.$$('.last li')).length, 'the last round explains itself')
        await who.press('[data-tab="mine"]')
      }
      for (const kind of hand) await layByTap(who, kind)
      assert.equal(await who.page.$$eval('.host .cell.mine', cells => cells.length), hand.length)
      await check(who, `card panel, round ${round}`, true)
      await who.shot(`round-${round}`)

      if (round === 1) {
        // Take one back, undo that, and come back after closing the tab.
        await who.press('[data-act="back"]')
        assert.equal((await who.page.$$('.host .cell.mine')).length, 4)
        await who.press('[data-act="undo"]')
        assert.equal((await who.page.$$('.host .cell.mine')).length, 5)
        await who.page.goto(address)
        await who.round(1)
        assert.equal((await who.page.$$('.host .cell.mine')).length, 5, 'the draft survives')
      }
      await who.press('[data-act="try"]')
      assert.match(await who.text('.status'), STILL)
      await check(who, `test fight, round ${round}`, true)
      if (round < 3) {
        assert.equal(
          await who.page.$eval('[data-pick="known"]', option => option.hasAttribute('aria-disabled')),
          round === 1,
        )
        for (const level of ['hard', 'known', 'normal', 'easy', 'still'].slice(round === 1 ? 2 : 0)) {
          await who.choose('[data-against]', level)
          const said = { known: /^Without their new cards/, still: STILL }[level] ?? new RegExp(`of 5 ${level} guesses`)
          assert.match(await who.text('.status'), said)
          await who.shot(`try-${round}-${level}`)
        }
      }
      if (await who.page.$eval('body', body => body.classList.contains('previewing'))) await who.press('.shut')
      await check(who, `after a try, round ${round}`, true)
      await who.shot(`tried-${round}`)
      await who.press('[data-act="try"]')
      await pause(200)
      await who.shot(`try-${round}`)
      await who.press('[data-act="lock"]')
      await who.page.waitForSelector('[data-skip]', { visible: true })
      await check(who, `watching round ${round}`, true)
      await who.shot(`watch-${round}`)
      await who.skip()
    }
    await who.page.waitForSelector('#play[data-phase="done"]')
    assert.match(await who.text('.b-big'), /\d+ to \d+ wedges/)
    await who.shot('end')
    await check(who, 'the end', true)
    await who.go('[data-act="again"]')
    await who.round(1)
    return who
  },

  async 'two players on one phone, who never see the cards of the other'() {
    const who = await visitor('couch', PHONE)
    await who.lobby()
    const first = await who.page.$eval('#pn', input => input.value)
    await who.press('#couch')
    await who.page.waitForSelector('dialog [name="second"]')
    await check(who, 'the second player', true)
    await who.shot('second')
    await who.page.$eval(
      '[name="second"]',
      (input, name) => {
        input.value = name
        input.dispatchEvent(new Event('input'))
      },
      first,
    )
    assert.equal(await who.page.$eval('[name="second"]', input => input.checkValidity()), false)
    await who.page.$eval('[name="second"]', input => {
      input.value = 'Second Sam'
      input.dispatchEvent(new Event('input'))
    })
    await who.go('dialog .go')
    const takes = async name => {
      await who.page.waitForFunction(
        name => document.querySelector('dialog.pass[open] button:not(:disabled)')?.textContent === `I am ${name}`,
        {},
        name,
      )
      await check(who, `pass to ${name}`, true)
      const veil = await who.page.$eval('dialog.pass', it => getComputedStyle(it, '::backdrop').backgroundColor)
      assert.match(veil, /^rgb\(/, 'nothing shows through')
    }
    const order = [first, 'Second Sam', 'Second Sam', first, first, 'Second Sam']
    for (const [turn, name] of order.entries()) {
      const round = Math.floor(turn / 2) + 1
      await takes(name)
      if (turn < 3) await who.shot(`pass-${turn}`)
      if (turn === 1) {
        await who.page.keyboard.press('Escape')
        await who.page.keyboard.press('Escape')
        await takes(name)
        await who.page.reload()
        await takes(name)
      }
      await who.press('dialog.pass button')
      await who.round(round)
      assert.equal((await who.page.$$('.host .cell.mine')).length, 0, 'nothing of the other player')
      assert.equal(await who.text('.score .you'), name)
      for (const kind of HANDS[round - 1]) await layByTap(who, kind)
      if (turn === 1) await who.shot('build')
      await who.press('[data-act="lock"]')
      if (turn % 2) {
        await who.page.waitForSelector('[data-skip]', { visible: true })
        await who.skip()
      }
    }
    await takes('Second Sam')
    await who.press('dialog.pass button')
    await who.press('.flag')
    await who.press('dialog .danger')
    await who.page.waitForSelector('#play[data-phase="done"]')
    assert.equal(await who.text('.b-big h3'), `${first} takes the Big Cheese`)
    await check(who, 'the end', true)
    await who.shot('end')
    const played = new URL(who.page.url()).pathname
    await who.lobby()
    const row = await who.page.waitForSelector(`#fights a[href="${played}"]`)
    assert.match(await row.evaluate(it => it.textContent), /Second Sam.*only on this device/)
    await who.shot('history')
    await who.go(`#fights a[href="${played}"]`)
    await who.page.waitForSelector('#play[data-phase="done"]')
    await who.go('[data-act="again"]')
    await takes(first)
    return who
  },

  async 'a gate as a sentence, and a test fight where the player steers the rival'() {
    const who = await visitor('sentence', PHONE)
    await who.lobby()
    await who.go('#bot')
    await who.round(1)
    await who.press('[data-take="gate"]')
    await who.page.waitForSelector('dialog.sentence')
    await check(who, 'the sentence', true)
    await who.shot('open')
    await who.press('[data-test="3"]')
    assert.match(await who.text('.q-say'), /^If the rival is down, play Rising Uppercut. Otherwise play Leg Sweep.$/)
    await who.press('[data-part="no"]')
    await check(who, 'the moves of the sentence', true)
    await who.shot('moves')
    await who.press('[data-move="kick"]')
    await who.press('[data-part="test"]')
    await who.press('[data-test="0"]')
    assert.match(await who.text('.q-say'), /the rival is close, play Rising Uppercut. Otherwise play Roundhouse/)
    await who.press('dialog.sentence [data-use]')
    await who.page.waitForSelector('.host .cell.mine')
    assert.equal((await who.page.$$('.host .cell.mine')).length, 3)
    await who.shot('laid')

    await who.press('[data-act="try"]')
    assert.match(await who.text('.status'), STILL)
    assert.match(await who.text('.b-panel .notes'), /The gate on A2 (said yes|always said)/)
    await check(who, 'the test', true)
    await pause(300)
    await who.shot('test')
    // It runs at once, without the show of a round, and goes on until it is paused.
    assert.equal(await who.text('[data-act="play"]'), 'Pause')
    const live = () => who.page.$eval('.beats .live', beat => Number(beat.dataset.beat))
    await who.page.waitForFunction(() => Number(document.querySelector('.beats .live').dataset.beat) >= 2)
    await who.press('[data-act="play"]')
    assert.equal(await who.text('[data-act="play"]'), 'Play')
    const stopped = await live()
    assert.match(await who.text('.told'), new RegExp(`^Beat ${stopped}\\.`), 'the choice is for the beat on screen')
    await pause(1500)
    assert.equal(await live(), stopped)
    await who.press('[data-act="play"]')
    await who.page.waitForFunction(n => Number(document.querySelector('.beats .live').dataset.beat) !== n, {}, stopped)
    await who.press('[data-beat="1"]')
    await who.press('[data-act="play"]')
    await who.press('[data-beat="1"]')
    const damage = () => who.page.$$eval('.beats [data-beat]', all => all.map(each => each.getAttribute('aria-label')))
    const before = await damage()
    await who.press('[data-act="step"]')
    assert.match(await who.text('.told'), /^Beat 2./)
    await who.press('[data-foe="block"]')
    assert.match(await who.text('.told'), /^Beat 2\..*Shield Push/)
    assert.match(await who.text('.status'), /^With your 1 choice: /)
    assert.notDeepEqual(await damage(), before)
    await pause(900)
    await who.shot('steered')
    await who.press('.shut')
    assert.equal(await who.page.$('.beats'), null)
    await who.press('[data-act="try"]')
    assert.match(await who.text('.status'), /^With your 1 choice/, 'the choices stay for the next test')
    await who.press('[data-act="forget"]')
    assert.match(await who.text('.status'), STILL)
    return who
  },

  async 'the time for a turn is over, and what lies on the board is locked'() {
    const who = await visitor('clock', PHONE)
    await who.lobby()
    assert.equal(await who.page.$eval('#turn button', button => button.value), '3')
    await who.choose('#turn', '1')
    await who.go('#bot')
    await who.round(1)
    assert.match(await who.text('.clock'), /^(1:00|0:5\d)$/)
    await layByTap(who, 'jab')
    await who.page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('cheese:clock:')))
    await who.page.evaluate(() => {
      const key = Object.keys(localStorage).find(each => each.startsWith('cheese:clock:'))
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), left: 3000 }))
    })
    await who.page.reload()
    await who.page.waitForSelector('[data-skip]', { visible: true })
    await who.skip()
    await who.round(2)
    assert.equal((await who.page.$$('.host .cell.old')).length, 1, 'the card that lay there')
    assert.match(await who.text('.clock'), /^(1:00|0:5\d)$/, 'a new round, a new minute')
    await who.lobby()
    await who.choose('#turn', '0')
    await who.go('#bot')
    await who.round(1)
    assert.equal(await who.page.$eval('.clock', clock => clock.hidden), true, 'no limit, no clock')
    return who
  },

  async 'the same with the keyboard alone'() {
    const who = await visitor('keys', DESK)
    const { keyboard } = who.page
    const focus = () =>
      who.page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent)
    await who.lobby()
    await check(who, 'lobby', false)
    for (let i = 0; i < 40 && !/^Fight the bot/.test(await focus()); i++) await keyboard.press('Tab')
    await Promise.all([who.page.waitForNavigation(), keyboard.press('Enter')])
    await who.round(1)
    assert.match(await who.text('.status'), /^More health wins the round/)
    for (let i = 0; i < 40 && !/^A2, empty/.test(await focus()); i++) await keyboard.press('Tab')
    for (let i = 0; i < 4; i++) {
      await keyboard.press('Enter') // into the hand
      for (let n = 0; n <= i; n++) await keyboard.press('ArrowRight')
      await keyboard.press('Enter') // lays the card and goes back to the board
      await who.page.waitForFunction(
        n => document.querySelectorAll('.host .cell.mine').length === n,
        { timeout: patience(3) },
        i + 1,
      )
      await keyboard.press('Escape')
      if (i < 3) await keyboard.press('ArrowRight')
    }
    assert.match(await focus(), /^D2, .*new/)
    await keyboard.down('Shift')
    await keyboard.press('ArrowUp')
    await keyboard.up('Shift')
    assert.match(await focus(), /then up to D1, still empty/)
    await keyboard.press('Delete')
    assert.match(await focus(), /^D2, empty/)
    await keyboard.down('Control')
    await keyboard.press('z')
    await keyboard.up('Control')
    assert.match(await focus(), /^D2, .*new/)
    await who.shot('board')
    for (let i = 0; i < 60 && (await focus()) !== 'Lock in'; i++) await keyboard.press('Tab')
    assert.match(await who.text('.status'), /free gate/)
    await keyboard.press('Enter')
    await who.page.waitForSelector('[data-skip]', { visible: true })
    await who.shot('watch')
    // The focus goes along: from the fight to the board, and at the end to the result.
    await keyboard.press('Tab')
    assert.equal(await focus(), 'Skip to my cards')
    await keyboard.press('Enter')
    await who.round(2)
    assert.match(await focus(), /^D1, empty/, 'the cell with the plus')
    await keyboard.press('Tab')
    for (let i = 0; i < 60 && (await focus()) !== 'Give up this fight'; i++) await keyboard.press('Tab')
    await keyboard.press('Enter')
    await keyboard.press('Tab')
    await keyboard.press('Enter')
    await who.page.waitForSelector('#play[data-phase="done"]')
    assert.equal(await focus(), 'You gave up')
    return who
  },

  async 'dragging with a mouse and with a finger'() {
    const desk = await visitor('mouse', DESK)
    await desk.lobby()
    await desk.go('#bot')
    await desk.round(1)
    const middle = async (who, selector) => {
      const box = await (await who.page.$(selector)).boundingBox()
      return [box.x + box.width / 2, box.y + box.height / 2]
    }
    const { mouse } = desk.page
    const pull = async (from, to) => {
      await mouse.move(...(await middle(desk, from)))
      await mouse.down()
      await mouse.move(...(await middle(desk, to)), { steps: 6 })
      await desk.shot('drag')
      await mouse.up()
    }
    const at = cell => `.host .cell[data-at="${cell}"]`
    await pull('.tile[data-take="kick"]', at('A2'))
    await desk.page.waitForSelector(`${at('A2')}.mine`)
    await pull(at('A2'), at('C3'))
    await desk.page.waitForSelector(`${at('C3')}.mine`)
    assert.equal(await desk.page.$(`${at('A2')}.mine`), null)
    assert.match(await desk.text('.status'), /enters at A2/)

    const phone = await visitor('finger', PHONE)
    await phone.lobby()
    await phone.go('#bot')
    await phone.round(1)
    const { touchscreen } = phone.page
    const [x, y] = await middle(phone, '.tile[data-take="sweep"]')
    const [tx, ty] = await middle(phone, at('A2'))
    const finger = await touchscreen.touchStart(x, y)
    for (let i = 1; i <= 8; i++) await finger.move(x + ((tx - x) * i) / 8, y + ((ty + 46 - y) * i) / 8)
    await phone.shot('drag')
    await finger.end()
    await phone.page.waitForSelector(`${at('A2')}.mine`)
    assert.deepEqual(phone.errors, [])
    return desk
  },

  async 'a page that does not load says so'() {
    for (const [path, script] of [
      ['/', 'lobby'],
      ['/m/local-0', 'match'],
    ]) {
      const who = await visitor(`broken-${script}`, PHONE)
      await who.page.setRequestInterception(true)
      who.page.on('request', request =>
        new RegExp(`/${script}[\\w-]*\\.js`).test(request.url()) ? request.abort() : request.continue(),
      )
      await who.page.goto(base + path)
      await who.page.waitForSelector('#broken', { visible: true, timeout: patience(8) })
    }
    return { errors: [] }
  },

  async 'our menus work with the keyboard, and there is no other kind'() {
    const who = await visitor('menu', DESK)
    const { keyboard } = who.page
    const open = () => who.page.$('.options:popover-open')
    const now = () => who.page.$eval('#turn button', button => button.value)
    await who.lobby()
    await who.page.focus('#turn button')
    await keyboard.press('ArrowDown')
    assert.ok(await open())
    await check(who, 'an open menu', false)
    await who.shot('open')
    await keyboard.press('ArrowDown')
    await keyboard.press('Enter')
    assert.deepEqual([await now(), await open()], ['5', null])
    await keyboard.press('Enter')
    await keyboard.type('no')
    await keyboard.press('Enter')
    assert.equal(await now(), '0')
    await keyboard.press('Enter')
    await keyboard.press('ArrowUp')
    await keyboard.press('Escape')
    assert.deepEqual([await now(), await open()], ['0', null], 'Escape changes nothing')
    assert.ok(await who.page.$eval('#turn button', button => button === document.activeElement))
    await who.press('#turn button')
    await who.press('.hero h1')
    assert.equal(await open(), null, 'a click elsewhere closes it')
    await who.go('#bot')
    await who.round(1)
    assert.equal(await who.page.$('select'), null)
    await who.press('[data-against]')
    await who.shot('against')
    await keyboard.press('Escape')
    await who.press('[data-take="gate"]')
    await who.press('[data-other]')
    assert.equal(await who.page.$('select'), null)
    await who.press('[data-field]')
    await who.shot('field')
    await keyboard.press('Escape')
    assert.ok(await who.page.$('dialog [data-field]'), 'Escape closes the menu and not the sheet')
    return who
  },

  async 'asking a gate everything'() {
    const who = await visitor('gate', PHONE)
    await who.lobby()
    await who.go('#bot')
    await who.round(1)
    const use = async () => {
      await who.press('[data-use]')
      await who.page.waitForFunction(() => !document.querySelector('dialog'))
    }
    await layByTap(who, 'gate')
    await who.press('[data-ask="0"]')
    await check(who, 'question', true)
    await who.shot('question')
    await who.choose('[data-field="0"]', 'opp_last')
    await who.press('[data-choice="0"][data-value="jab"]')
    await who.press('[data-add]')
    await who.choose('[data-join="0"]', 'or')
    await who.choose('[data-field="1"]', 'my_hp')
    await who.press('[data-kind="1"]')
    await check(who, 'question with two parts', true)
    await who.shot('question-2')
    await use()
    assert.match(
      await who.text('[data-ask="0"] small'),
      /last move is Shield Push or Jab Flurry, or my health is at most .*health/,
    )
    await who.press('[data-act="more"]')
    await use()
    await who.press('[data-act="more"]')
    await use()
    assert.equal((await who.page.$$('.ask')).length, 3)
    assert.equal(await who.page.$('[data-act="more"]'), null)
    await check(who, 'gate with three questions', true)
    await who.shot('three')
    return who
  },

  async 'an invitation opens again by itself, and a closed tab finds its fight'() {
    const who = await visitor('patient', PHONE)
    await who.lobby()
    // An earlier invitation of this tab opened again as often as it may. This one starts anew.
    await who.page.evaluate(() => sessionStorage.setItem('reopened', 6))
    await who.go('#friend')
    await who.alone()
    const link = await who.text('.strip output')
    await layByTap(who, 'grab')
    const first = who.page.url()
    if (site) {
      const id = first.split('/m/')[1]
      for (const row of site.rows) if (row.data.match === id) row.createdAt -= 295_000 // more, and it would be too far from its own `at` to count
      await who.page.reload() // an open page reads only new rows, so it would not notice
      await who.page.waitForFunction(url => location.href !== url, { timeout: patience(15) }, first)
      await who.alone()
      assert.equal(await who.text('.strip output'), link, 'the link that was sent still works')
      assert.equal((await who.page.$$('.host .cell.mine')).length, 1, 'the cards come along')
    }
    const address = who.page.url()
    await who.lobby()
    await who.page.waitForSelector('#resume', { visible: true })
    await who.shot('resume')
    await check(who, 'lobby with a running fight', true)
    await who.go('#resume')
    assert.equal(who.page.url(), address)
    await who.alone()
    await who.press('[data-act="leave"]')
    await who.press('dialog [value="yes"]')
    await who.page.waitForSelector('#play[data-phase="done"]')
    return who
  },

  async 'a rival cannot hide a running fight, and a full storage stops nobody without a word'() {
    const who = await visitor('hidden', DESK)
    await who.lobby()
    if (site) {
      await who.go('#friend')
      await who.alone()
      const { pathname } = new URL(who.page.url())
      const { createdAt } = site.rows.at(-1)
      for (let i = 1; i <= 61; i++)
        site.rows.push({ id: `junk-${i}`, createdAt: createdAt + i, data: { match: pathname.slice(3), i } })
      await who.lobby()
      await who.page.waitForSelector('#resume', { visible: true })
      assert.equal(await who.page.$eval('#resume', link => link.getAttribute('href')), pathname)
      await who.shot('resume')
    }
    await who.page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError')
      }
    })
    await who.press('#bot')
    await who.page.waitForFunction(() => /no room left/.test(document.querySelector('#oops').textContent))
    assert.equal(new URL(who.page.url()).pathname, '/')
    return { errors: [] }
  },

  async 'an invitation in any script leads both to one fight'() {
    const query = `?room=${encodeURIComponent('チーズ')}`
    const [who, friend] = [await visitor('kana', DESK), await visitor('kana-friend', DESK)]
    for (const each of [who, friend]) {
      await each.lobby(query)
      await each.go('#friend')
    }
    assert.equal(friend.page.url(), who.page.url())
    await who.lobby(`?room=${encodeURIComponent('🧀')}`)
    assert.equal(await who.text('#friend'), 'Invite a friend', 'no room is left of it, so nobody can be there')
    await who.page.type('#room', '🧀')
    await who.page.waitForFunction(() => document.querySelector('#copy').disabled)
    assert.match(await who.text('#copy'), /needs a letter or a digit/)
    return who
  },

  async 'older fights can be asked for again after a failure'() {
    const who = await visitor('historian', DESK)
    let refused = 0
    await who.page.setRequestInterception(true)
    who.page.on('request', request => {
      const { pathname } = new URL(request.url())
      // A refusal is not tried again, and without the fights of the other stories nothing else changes the list.
      if (pathname.endsWith('/query/older')) return (refused++, request.respond({ status: 400, body: '{}' }))
      if (pathname.endsWith('/query/recent'))
        return request.respond({ contentType: 'application/json', body: '{"rows":[],"truncated":false}' })
      request.continue()
    })
    await who.lobby()
    await who.page.waitForFunction(() => document.querySelector('#more')?.textContent === 'Older fights')
    for (const times of [1, 2]) {
      await who.press('#more')
      await who.page.waitForFunction(() => !document.querySelector('#more').disabled, { timeout: patience(3) })
      assert.equal(refused, times)
    }
    return { errors: [] }
  },

  async 'the arena is there before a fight starts'() {
    const who = await visitor('early', DESK)
    const arrived = who.page.waitForResponse(answer => /\/match-[\w]+\.js/.test(answer.url()))
    await who.lobby()
    await arrived
    return who
  },

  async 'a double click on the lock is not an answer'() {
    const who = await visitor('double', DESK)
    await who.lobby()
    await who.press('[data-c="#ffd84a"]') // almost the color of the bot
    await who.go('#bot')
    await who.round(1)
    await who.press('.tile[data-take="jab"]')
    const lock = await who.page.waitForSelector('[data-act="lock"]')
    await lock.click({ count: 2 })
    await pause(1000)
    assert.equal(await who.page.$eval('#play', play => play.dataset.phase), 'choose')
    assert.match(await who.text('.status'), /still lay 3 cards/)
    await who.press('[data-act="lock"]')
    await who.page.waitForSelector('[data-skip]', { visible: true })
    assert.match(await who.text('.strip p'), /^Your rival wears a new color/)
    return who
  },

  async 'a phone held sideways shows board, cards and buttons at once'() {
    const who = await visitor('sideways', { ...PHONE, width: 844, height: 390 })
    await who.lobby()
    await who.go('#bot')
    await who.round(1)
    const inside = selector =>
      who.page.$$eval(selector, all =>
        all.every(each => {
          const box = each.getBoundingClientRect()
          return box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth
        }),
      )
    assert.ok(await inside('.host .cell'))
    for (const kind of HANDS[0]) await layByTap(who, kind)
    for (const what of ['.host .cell', '.acts button', '.flag']) assert.ok(await inside(what), what)
    await check(who, 'sideways', true)
    await who.press('[data-act="try"]')
    await who.press('.shut')
    assert.ok(await inside('.acts button'))
    await who.press('[data-act="lock"]')
    await who.page.waitForSelector('[data-skip]', { visible: true })
    assert.equal(await who.page.evaluate(() => scrollY), 0)
    for (const what of ['#hud', '[data-skip]']) assert.ok(await inside(what), what)
    return who
  },

  async 'a small phone shows the hand, the pipes and the choices for the rival'() {
    await smallPhone({})
    return smallPhone({ wide: true })
  },

  async 'a window of any usual size shows the whole hand, the buttons and the way out of a fight'() {
    const who = await visitor('window', DESK)
    await who.lobby()
    await who.go('#bot')
    await who.round(1)
    const sizes = [
      [1024, 700],
      [1280, 720],
      [1366, 768],
      [1280, 900],
      [1920, 1080],
    ]
    /** What is not fully on the screen, or cut off by its own box. */
    const hidden = selectors =>
      who.page.evaluate(
        all =>
          all.filter(selector => {
            const each = document.querySelector(selector)
            const [box, panel] = [each, each.closest('.b-panel') ?? document.body].map(e => e.getBoundingClientRect())
            return box.top < 0 || box.right > innerWidth || box.bottom > Math.min(innerHeight, panel.bottom)
          }),
        selectors,
      )
    const hand = ['.tile[data-take="jab"]', '.fan:last-child .tile:last-child', '[data-act="lock"]', '.track', '.gate0']
    for (const [width, height] of sizes) {
      await who.page.setViewport({ width, height })
      await pause(150)
      assert.deepEqual(await hidden(hand), [], `${width} x ${height}`)
      await check(who, `${width} x ${height}`, false)
      await who.shot(`${width}`)
    }
    for (const kind of HANDS[0]) await layByTap(who, kind)
    await who.press('[data-act="lock"]')
    await who.page.waitForSelector('[data-skip]', { visible: true })
    for (const [width, height] of sizes) {
      await who.page.setViewport({ width, height })
      await pause(150)
      assert.deepEqual(await hidden(['#hud', '#pp', '[data-skip]']), [], `a fight at ${width} x ${height}`)
      await who.shot(`fight-${width}`)
    }
    return who
  },

  async 'on a full board a card can be chosen before its cell'() {
    const who = await visitor('full', DESK)
    await who.lobby()
    await who.go('#bot')
    await who.round(1)
    await who.press('.tile[data-take="jab"]')
    await who.press('[data-way="out"][data-go="left"]') // off the board, so the pipes lead nowhere new
    await who.press('[data-act="done"]')
    assert.equal(await who.page.$('.host .cell.hint'), null)
    await who.press('.tile[data-take="kick"]')
    assert.match(await who.text('.status'), /tap the cell for Roundhouse/)
    assert.equal(await who.page.$eval('.tile[data-take="kick"]', tile => tile.ariaPressed), 'true')
    await who.press('.host .cell[data-at="B2"]')
    assert.match(await who.page.$eval('.host .cell[data-at="B2"]', cell => cell.ariaLabel), /^B2, Roundhouse, new/)
    await who.press('[data-act="try"]')
    await who.page.waitForSelector('.beats')
    await who.page.keyboard.press('Escape')
    assert.equal(await who.page.$('.beats'), null, 'Escape closes the test')
    return who
  },

  async 'a hidden tab locks in time, and the newest cards count'() {
    if (!site) return visitor('hidden', DESK) // needs to turn the clock of the collection
    const [anna, ben] = await Promise.all([visitor('idle', DESK), visitor('guest', DESK)])
    await anna.lobby()
    await anna.choose('#turn', '1')
    await anna.go('#friend')
    const link = await (await anna.page.waitForSelector('.strip output')).evaluate(element => element.textContent)
    await ben.lobby(new URL(link).search)
    await ben.go('#friend')
    await anna.round(1)
    const id = anna.page.url().split('/m/')[1]
    /** Seconds to choose cards, as the page shows them. */
    const left = async () => {
      const [minutes, seconds] = (await anna.text('.clock')).split(':').map(Number)
      return minutes * 60 + seconds
    }
    const early = ((await left()) - 30) * 1000
    for (const row of site.rows) if (row.data.match === id) row.createdAt -= early
    await anna.page.reload()
    await anna.round(1)
    const second = await anna.page.browserContext().newPage()
    await (await second.createCDPSession()).send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await second.goto(anna.page.url())
    await (await second.waitForSelector('.tile[data-take="kick"]')).click()
    await second.waitForSelector('.host .cell.mine')
    assert.equal(await anna.page.$('.host .cell.mine'), null, 'the first tab knows nothing of it')
    await second.close()
    await anna.page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { get: () => true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const rest = await left()
    assert.ok(rest > 8, `only ${rest} seconds left, too few to tell early from late`)
    await anna.page.waitForSelector('#play[data-phase="locked"]', { timeout: (rest - 5) * 1000 })
    assert.match(await anna.text('.b-big h3'), /^Your 1 card is locked$/)
    return anna
  },

  async 'a tie says who wins and why, before and after the last round'() {
    const { id, game } = await levelMatch()
    const who = await visitor('tie', PHONE)
    const open = async rows => {
      await who.lobby()
      await who.page.evaluate(
        (key, value) => localStorage.setItem(key, value),
        `cheese:practice:${id}`,
        JSON.stringify({ ...game, rows }),
      )
      await who.page.goto(`${base}/m/${id}`)
    }
    await open(game.rows.filter(row => row.data.round !== 6))
    await who.round(6)
    assert.match(await who.text('.status'), /^Last round, \d+ to \d+ wedges\./)
    await who.shot('before')
    await open(game.rows)
    await who.page.waitForSelector('#play[data-phase="done"]')
    assert.match(
      await who.text('.b-big'),
      /When the wedges are level, more damage in the whole fight wins\. You dealt \d+, House Rat dealt \d+\./,
    )
    await who.shot('after')
    await check(who, 'a tie', true)
    return who
  },

  async 'no connection: the lock waits and then goes through'() {
    const [anna, ben] = await Promise.all([visitor('offline', PHONE), visitor('online', DESK)])
    await anna.lobby()
    await anna.go('#friend')
    const link = await (await anna.page.waitForSelector('.strip output')).evaluate(element => element.textContent)
    await ben.lobby(new URL(link).search)
    await ben.go('#friend')
    await anna.round(1)
    for (const kind of ['kick', 'sweep', 'grab', 'jab']) await layByTap(anna, kind)
    await anna.page.setOfflineMode(true)
    await anna.press('[data-act="lock"]')
    await anna.page.waitForFunction(() => /No connection/.test(document.querySelector('.status').textContent), {
      timeout: 6000,
    })
    await anna.shot('waits')
    await anna.page.setOfflineMode(false)
    await anna.page.waitForSelector('#play[data-phase="locked"]', { timeout: 15_000 })
    return ben
  },

  async 'an address without a fight says so'() {
    const who = await visitor('nowhere', PHONE)
    await who.page.goto(`${base}/m/0123456789abcdef`)
    await who.page.waitForSelector('#nofight', { visible: true, timeout: 15_000 })
    assert.equal(await who.page.$eval('#arena', arena => arena.offsetParent), null)
    await who.page.goto(`${base}/m/local-0123456789abcdef`)
    await who.page.waitForSelector('#nofight', { visible: true })
    assert.match(await who.text('#nowhy'), /only on the device where it was fought/)
    // The real site answers every address without a file with the page. The one for tests does not.
    const html = await (await fetch(base)).text()
    await who.page.setRequestInterception(true)
    who.page.on('request', request =>
      request.url().endsWith('/nothing/here')
        ? request.respond({ contentType: 'text/html', body: html })
        : request.continue(),
    )
    await who.page.goto(`${base}/nothing/here`)
    await who.page.waitForSelector('#lobby', { visible: true })
    assert.equal(await who.page.evaluate(() => location.pathname), '/')
    return { errors: [] }
  },

  async 'who only watches can take part, and the link of a waiting fight says what to do'() {
    const [anna, ben] = await Promise.all([visitor('host', DESK), visitor('watcher', PHONE)])
    await ben.page.goto(`${base}/m/demobrie`)
    await ben.page.waitForSelector('.strip [data-link]', { visible: true })
    await check(ben, 'watching a demo', true)
    await ben.page.evaluate(() => document.querySelector('#jump [data-i="end"]').click())
    await ben.page.waitForFunction(() => document.querySelector('.strip').getBoundingClientRect().bottom <= innerHeight)
    await ben.shot('finale')
    await anna.lobby()
    await anna.go('#friend')
    await anna.alone()
    assert.equal(await anna.page.title(), 'Waiting for a rival | The Big Cheese')
    await ben.page.goto(anna.page.url())
    await ben.page.waitForFunction(() => /waits for a friend/.test(document.querySelector('.strip')?.textContent))
    await check(ben, 'the address of a private fight', true)
    await ben.shot('private')
    await ben.go('.strip [data-bot]')
    await ben.round(1)
    assert.match(await ben.page.title(), /^Your turn: /)
    assert.deepEqual(anna.errors, [])
    return ben
  },

  async 'a player who opens a fight without a connection is still a player'() {
    const who = await visitor('dark', PHONE)
    await who.lobby()
    await who.go('#friend')
    await who.alone()
    await who.page.setRequestInterception(true)
    let down = true
    who.page.on('request', request =>
      down && request.url().includes('/_kitshn/') ? request.abort() : request.continue(),
    )
    await who.page.reload()
    await who.page.waitForSelector('#offline', { visible: true, timeout: patience(8) })
    await who.shot('offline')
    down = false
    await who.alone()
    assert.equal(await who.page.$eval('#offline', box => box.hidden), true)
    return { errors: [] }
  },

  async 'an old tab loads the new version before it opens a fight'() {
    const who = await visitor('old-tab', DESK)
    // The page of an old release names another script than the one that the site serves now.
    const old = (await (await fetch(base)).text()).replace(/(main-\w+\.js)/, '$1?old')
    let first = true
    await who.page.setRequestInterception(true)
    who.page.on('request', request => {
      const { pathname } = new URL(request.url())
      if (!first || pathname !== '/') return request.continue()
      first = false
      request.respond({ contentType: 'text/html', body: old })
    })
    await who.lobby()
    await who.go('#friend')
    await who.page.waitForFunction(() => /out of date/.test(document.querySelector('#oops').textContent))
    assert.match(new URL(who.page.url()).search, /^\?room=cheese-/)
    assert.equal(await who.text('#friend'), 'Join your friend')
    await who.go('#friend')
    await who.alone()
    return who
  },

  async 'a demo that does not load can be asked for again'() {
    const who = await visitor('no-demo', PHONE)
    await who.page.setRequestInterception(true)
    let down = true
    who.page.on('request', request =>
      down && request.url().endsWith('/matches/index.json') ? request.abort() : request.continue(),
    )
    await who.lobby()
    await who.press('#demo')
    await who.page.waitForFunction(() => /did not load/.test(document.querySelector('#demo').textContent))
    down = false
    await who.go('#demo')
    assert.match(who.page.url(), /\/m\/demo/)
    return { errors: [] }
  },

  async 'two people meet through a link'() {
    const [anna, ben] = await Promise.all([visitor('anna', PHONE), visitor('ben', DESK)])
    await anna.lobby()
    await anna.go('#friend')
    const link = await (await anna.page.waitForSelector('.strip output')).evaluate(element => element.textContent)
    await layByTap(anna, 'jab')
    await anna.shot('waiting')
    await check(anna, 'waiting', true)
    await ben.lobby(new URL(link).search)
    await ben.shot('invited')
    await ben.go('#friend')
    assert.equal(ben.page.url(), anna.page.url())
    await Promise.all([anna.round(1), ben.round(1)])
    assert.equal((await anna.page.$$('.host .cell.mine')).length, 1, 'cards laid while waiting stay')
    for (const kind of ['kick', 'sweep', 'grab']) await layByTap(anna, kind)
    await anna.press('[data-act="done"]')
    await anna.press('[data-act="say"]')
    await anna.page.type('dialog input', 'Hi <img src=x onerror=alert(1)>')
    await anna.press('dialog [value="yes"]')
    await anna.page.waitForSelector('[data-act="say"].set')
    await anna.press('[data-act="lock"]')
    await anna.page.waitForSelector('#play[data-phase="locked"]')
    assert.match(await anna.text('.status'), /^Waiting for /)
    assert.match(await anna.text('.clock'), /^\d:\d\d$/)
    await anna.shot('locked')
    await ben.page.waitForFunction(() => /has locked/.test(document.querySelector('.score').textContent))
    await ben.press('.tile[data-take="uppercut"]')
    assert.match(await ben.text('.status'), /has locked\.$/)
    await ben.shot('rival-locked')
    await ben.press('[data-act="lock"]')
    assert.equal(await ben.text('[data-act="lock"]'), 'Lock anyway')
    await pause(800) // a double click is not an answer
    await ben.press('[data-act="lock"]')
    await Promise.all([anna.skip(), ben.skip()])
    await Promise.all([anna.round(2), ben.round(2)])
    await ben.press('[data-tab="last"]')
    assert.match(await ben.text('.says'), /Hi img srcx/)
    assert.equal(await ben.page.$('.says img'), null)
    await ben.shot('round-2')
    await anna.press('[data-act="leave"]')
    await anna.press('dialog [value="yes"]')
    await ben.page.waitForSelector('#play[data-phase="done"]', { timeout: patience(15) })
    assert.match(await ben.text('.b-big h3'), /is yours/)
    await anna.page.setViewport({ ...PHONE, width: 844, height: 390 })
    await anna.page.waitForSelector('.strip [data-link]', { visible: true })
    await check(anna, 'the end, sideways', true)
    await anna.shot('end-sideways')
    assert.deepEqual(anna.errors, [])
    return ben
  },
}

/** One match has to open before anything else is worth trying. If not, the page says why. */
async function preflight() {
  const who = await visitor('preflight', DESK)
  await who.lobby()
  await who.go('#bot')
  await who.page.waitForFunction(
    () => document.body.dataset.mode || /did not load/.test(document.querySelector('#msg').textContent),
    { timeout: patience(10) },
  )
  assert.equal(await who.page.evaluate(() => document.body.dataset.mode), 'build', who.errors.join('\n'))
}

/** Runs with visitors of its own, and closes their pages afterwards, because every open arena costs time. */
const withCast = run =>
  cast.run([], async () => {
    try {
      return await run()
    } catch (error) {
      await Promise.all(cast.getStore().map(keep))
      throw error
    } finally {
      await Promise.all(cast.getStore().map(who => who.page.browserContext().close()))
    }
  })

/** What a visitor of a failed story saw last. A page that hangs gives no picture, and must not hold up the others. */
async function keep({ name, page, errors }) {
  const at = join(FAILURES, `${name}-last`)
  const picture = page.screenshot({ path: `${at}.png` }).catch(error => errors.push(`no picture: ${error.message}`))
  await Promise.race([picture, pause(10_000)])
  await writeFile(`${at}.txt`, [page.url(), ...errors].join('\n') + '\n')
}

const only = process.argv[2]
await mkdir(FAILURES, { recursive: true })
await withCast(preflight).catch(async error => {
  console.log(`FAIL the page does not open\n${error.message}`)
  await browser.close()
  await site?.close()
  process.exit(1)
})
const chosen = Object.entries(stories).filter(([name]) => !only || name.includes(only))
if (!chosen.length) console.log(`FAIL no story has "${only}" in its name`)
let failed = !chosen.length

async function play([name, story]) {
  const start = Date.now()
  const took = () => `(${((Date.now() - start) / 1000).toFixed(1)} s)`
  try {
    await withCast(async () => {
      const { errors } = await story()
      assert.deepEqual(errors, [], 'errors on the page')
    })
    console.log(`ok   ${name} ${took()}`)
  } catch (error) {
    failed = true
    console.log(`FAIL ${name} ${took()}\n${String(error.stack).split('\n').slice(0, 24).join('\n')}`)
  }
}

// The next story starts as soon as one is over.
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    while (chosen.length) await play(chosen.shift())
  }),
)
await browser.close()
await site?.close()
if (failed) console.log(`Pictures of what failed: ${FAILURES}`)
process.exit(failed ? 1 : 0)
