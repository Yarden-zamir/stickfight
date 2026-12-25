// Plays the game through the real page in a hidden Chrome: a whole match against the bot with taps on a phone, one
// with the keyboard alone, a match between two browsers, and a check that everything can be read and pressed.
//
//   node tests/web/play.e2e.mjs                      serves src/ by itself
//   BASE=http://127.0.0.1:8787 node tests/web/play.e2e.mjs   a built site. The match of two then uses its real collection
//
// Needs puppeteer-core, which is not a dependency: PUPPETEER names a folder that has it in node_modules.
// SHOTS=/some/folder keeps pictures.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { serve } from './serve.mjs'

const require = createRequire(join(process.env.PUPPETEER ?? '/tmp/three-build', 'x.js'))
const puppeteer = (await import(pathToFileURL(require.resolve('puppeteer-core')))).default
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const DESK = { width: 1280, height: 900 }

const site = process.env.BASE ? null : await serve({ overlay: JSON.parse(process.env.OVERLAY ?? '{}') })
const base = process.env.BASE ?? site.origin
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'],
})
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

/** A page of its own person: nothing is shared with the other pages. */
const visitors = []
async function visitor(name, view) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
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
  const press = async selector => {
    const element = await page.waitForSelector(selector, { visible: true, timeout: 8_000 })
    await element.scrollIntoView()
    await (view.hasTouch ? element.tap() : element.click())
  }
  const self = {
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
    go: selector => Promise.all([page.waitForNavigation({ timeout: 8_000 }), press(selector)]),
    round: round =>
      Promise.race([
        broken,
        page.waitForFunction(
          n =>
            document.querySelector('.b-top h2')?.textContent.startsWith(`Round ${n} `) &&
            document.querySelector('#play')?.dataset.phase === 'choose' &&
            !document.querySelector('#play').hidden,
          { timeout: 12_000 },
          round,
        ),
      ]),
    /** The first board while nobody has come yet. */
    alone: () =>
      Promise.race([
        broken,
        page.waitForSelector('#play[data-phase="waiting"] .b-head', { visible: true, timeout: 12_000 }),
      ]),
    async skip() {
      await press('[data-skip]')
    },
  }
  self.broken = broken
  visitors.push(self)
  return self
}

const HANDS = [
  ['jump_kick', 'uppercut', 'gate', 'kick'],
  ['sweep', 'grab', 'cheese_throw'],
  ['block', 'jab', 'gate'],
  ['fondue', 'dash', 'uppercut'],
  ['nibble', 'charge', 'grab'],
  ['parry', 'kick', 'sidestep'],
]

/** Lays one card like a thumb does: the cell with the plus, or any cell when the pipes lead nowhere new. */
async function layByTap(who, kind) {
  const cell = (await who.page.$('.host .cell.hint')) ? '.host .cell.hint' : '.host .cell:not(.mine):not(.pick)'
  await who.press(cell)
  await who.press(`.tile[data-take="${kind}"]`)
  await who.page.waitForSelector('.b-panel [data-act="back"]')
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
        assert.equal((await who.page.$$('.host .cell.mine')).length, 3)
        await who.press('[data-act="undo"]')
        assert.equal((await who.page.$$('.host .cell.mine')).length, 4)
        await who.page.goto(address)
        await who.round(1)
        assert.equal((await who.page.$$('.host .cell.mine')).length, 4, 'the draft survives')
      }
      await who.press('[data-act="try"]')
      assert.match(await who.text('.status'), /win|lose|draw/i)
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
    for (let i = 0; i < 40 && !/^A2, empty/.test(await focus()); i++) await keyboard.press('Tab')
    for (let i = 0; i < 4; i++) {
      await keyboard.press('Enter') // into the hand
      for (let n = 0; n <= i; n++) await keyboard.press('ArrowRight')
      await keyboard.press('Enter') // lays the card and goes back to the board
      await who.page.waitForFunction(
        n => document.querySelectorAll('.host .cell.mine').length === n,
        { timeout: 3000 },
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
    await keyboard.press('Enter')
    await who.page.waitForSelector('[data-skip]', { visible: true })
    await who.shot('watch')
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

  async 'asking a gate everything'() {
    const who = await visitor('gate', PHONE)
    await who.lobby()
    await who.go('#bot')
    await who.round(1)
    const use = async () => {
      await who.press('[data-use]')
      await who.page.waitForFunction(() => !document.querySelector('dialog'))
    }
    await who.press('[data-group="gate"]')
    await layByTap(who, 'gate').catch(() => who.press('.tile[data-take="gate"]'))
    await who.press('[data-ask="0"]')
    await check(who, 'question', true)
    await who.shot('question')
    await who.page.select('[data-field="0"]', 'opp_last')
    await who.press('[data-choice="0"][data-value="jab"]')
    await who.press('[data-add]')
    await who.page.select('[data-join="0"]', 'or')
    await who.page.select('[data-field="1"]', 'my_hp')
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
    await who.go('#friend')
    await who.alone()
    const link = await who.text('.strip output')
    await layByTap(who, 'grab')
    const first = who.page.url()
    if (site) {
      const id = first.split('/m/')[1]
      for (const row of site.rows) if (row.data.match === id) row.createdAt -= 6 * 60_000
      await who.page.reload() // an open page reads only new rows, so it would not notice
      await who.page.waitForFunction(url => location.href !== url, { timeout: 15_000 }, first)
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
    await who.press('[data-act="quit"]')
    await who.press('dialog [value="quit"]')
    await who.page.waitForSelector('#play[data-phase="done"]')
    return who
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
    await anna.page.type('[data-taunt]', 'Hi <img src=x onerror=alert(1)>')
    await anna.press('[data-act="lock"]')
    await anna.page.waitForSelector('#play[data-phase="locked"]')
    assert.match(await anna.text('.b-panel'), /still choosing/)
    assert.match(await anna.text('.clock'), /^\d:\d\d$/)
    await anna.shot('locked')
    await ben.press('.tile[data-take="uppercut"]')
    await ben.press('[data-act="lock"]')
    assert.equal(await ben.text('[data-act="lock"]'), 'Lock anyway')
    await ben.press('[data-act="lock"]')
    await Promise.all([anna.skip(), ben.skip()])
    await Promise.all([anna.round(2), ben.round(2)])
    await ben.press('[data-tab="last"]')
    assert.match(await ben.text('.says'), /Hi img srcx/)
    assert.equal(await ben.page.$('.says img'), null)
    await ben.shot('round-2')
    await anna.press('[data-act="quit"]')
    await anna.press('dialog [value="quit"]')
    await ben.page.waitForSelector('#play[data-phase="done"]', { timeout: 15_000 })
    assert.match(await ben.text('.b-big h3'), /is yours/)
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
    { timeout: 10_000 },
  )
  assert.equal(await who.page.evaluate(() => document.body.dataset.mode), 'build', who.errors.join('\n'))
}

const only = process.argv[2]
await preflight().catch(async error => {
  console.log(`FAIL the page does not open\n${error.message}`)
  await browser.close()
  process.exit(1)
})
const results = await Promise.allSettled(
  Object.entries(stories)
    .filter(([name]) => !only || name.includes(only))
    .map(async ([name, story]) => {
      const start = Date.now()
      try {
        const { errors } = await story()
        assert.deepEqual(errors, [], 'errors on the page')
        console.log(`ok   ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`)
      } catch (error) {
        console.log(`FAIL ${name}\n${String(error.stack).split('\n').slice(0, 24).join('\n')}`)
        throw error
      }
    }),
)
if (results.some(result => result.status === 'rejected'))
  await Promise.all(visitors.map(who => who.shot('last')?.catch?.(() => {})))
await browser.close()
site?.close()
process.exit(results.some(result => result.status === 'rejected') ? 1 : 0)
