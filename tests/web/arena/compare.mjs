// Plays the same moments in two versions of the arena in a hidden Chrome, and tells where they differ: in the picture,
// the state of the fight, the page or the sound. For changes that must not be visible.
//
//   node tests/web/arena/compare.mjs HEAD                       these files against a commit
//   node tests/web/arena/compare.mjs ../other-checkout          or against another folder
//   node tests/web/arena/compare.mjs HEAD demofeta:2 --phone    one round of one match, on a phone. "end" is the finale
//
// Needs Chrome, or CHROME_PATH. The page has its own clock and its own dice, so two runs of one version are the same.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, symlink } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import puppeteer from 'puppeteer-core'
import { playRound, takeControl, useControls } from './scenario.js'

const HERE = fileURLToPath(new URL('../../..', import.meta.url))
const LAB = 'tests/web/arena/lab.js'
/** One of every generation of matches, every arena, a knockout, the finale, and the controls. */
const MOMENTS = [
  ...['demofeta:0', 'demofeta:2', 'demoboom:5', 'demoboom:end', '990b2257a7:3', 'd08c3cfe5c:1', 'bd14bd7178:3'],
  ...['demobrie:4:controls', '09109dc137:2:controls', 'bd14bd7178:1:controls'],
]
const DESK = { width: 1200, height: 900 }
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true }
const PAGES_AT_ONCE = 5
const PARTS = { state: 'the fight', joints: 'the bodies', page: 'the page', sound: 'the sound', picture: 'the picture' }
/** The graphics card is not exact. A small picture may differ by this much of 255. */
const NOISE = 2
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg' }

const chosen = process.argv.slice(2).filter(word => !word.startsWith('--'))
const [other, ...moments] = chosen
if (!other) throw Error('compare with what? Name a commit or a folder')
const viewport = process.argv.includes('--phone') ? PHONE : DESK

const before = await checkout(other)
const sites = await Promise.all([serve(before.dir), serve(HERE)])
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--mute-audio', ...(process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [])],
})
try {
  const wanted = moments.length ? moments : MOMENTS
  const jobs = wanted.flatMap(moment => sites.map(site => ({ moment, site })))
  const films = new Map()
  await Promise.all(
    Array.from({ length: PAGES_AT_ONCE }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) films.set(job.site.origin + job.moment, await film(job))
    }),
  )
  let different = 0
  for (const moment of wanted) {
    const [old, now] = sites.map(site => films.get(site.origin + moment))
    const found = differences(old, now)
    different += found.length
    console.log(`${moment}: ${old.length} moments, ${found.length ? found.length + ' differ' : 'the same'}`)
    for (const line of found.slice(0, 5)) console.log('  ' + line)
  }
  process.exitCode = different ? 1 : 0
} finally {
  await browser.close()
  for (const site of sites) site.close()
  await before.remove()
}

/** The files of a commit in a folder of their own, or a folder that is there already. */
async function checkout(name) {
  if (existsSync(join(name, LAB))) return { dir: resolve(name), remove: async () => {} }
  const dir = await mkdtemp(join(tmpdir(), 'cheese-arena-'))
  const files = execFileSync('git', ['archive', name, 'src', 'tests/web'], { cwd: HERE, maxBuffer: 1e9 })
  execFileSync('tar', ['-x', '-C', dir], { input: files })
  const remove = () => rm(dir, { recursive: true, force: true })
  if (!existsSync(join(dir, LAB))) {
    await remove()
    throw Error(`${name} has no ${LAB}, so nothing can hold its arena still`)
  }
  await symlink(join(HERE, 'node_modules'), join(dir, 'node_modules'))
  return { dir, remove }
}

/** The match page of one version, with a remote control instead of the game around the arena. */
async function serve(dir) {
  const bundle = await build({
    entryPoints: [join(dir, LAB)],
    bundle: true,
    write: false,
    format: 'esm',
    logLevel: 'warning',
  })
  const html = await readFile(join(dir, 'src/web/index.html'), 'utf8')
  const page = html.replace(/src="[^"]*main\.js"/, 'src="/lab.js"')

  async function answer(path) {
    if (path.startsWith('/m/')) return [page, 'text/html']
    if (path === '/lab.js') return [bundle.outputFiles[0].text, TYPES['.js']]
    const type = TYPES[extname(path)]
    if (path.startsWith('/matches/')) return [await readFile(join(HERE, path.replace('matches', 'archive'))), type]
    if (path.startsWith('/rules/')) return [await readFile(join(dir, 'src/web/old-rules', path.slice(7))), type]
    return [await readFile(join(dir, 'src/web', path)), type]
  }
  const server = createServer((request, response) =>
    answer(new URL(request.url, 'http://lab').pathname).then(
      ([body, type]) => response.writeHead(200, { 'Content-Type': type ?? 'text/plain' }).end(body),
      () => response.writeHead(404).end(),
    ),
  )
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}

/** Plays one moment and writes down everything that can be seen or heard. */
async function film({ moment, site }) {
  const [id, round, script] = moment.split(':')
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error))
  await page.setViewport(viewport)
  await page.evaluateOnNewDocument(takeControl)
  await page.goto(`${site.origin}/m/${id}`)
  // The clock of the page stands still, so it cannot wait for anything by itself.
  for (let tries = 0; ; tries++) {
    if (errors.length) throw errors[0]
    if (await page.evaluate(() => window.__arena?.state().phase === 'intro')) break
    if (tries > 100) throw Error(`${moment} does not start on ${site.origin}`)
    await new Promise(next => setTimeout(next, 100))
  }
  await page.evaluate(() => document.fonts.ready.then(() => {}))
  const log = await page.evaluate(script === 'controls' ? useControls : playRound, round)
  if (errors.length) throw errors[0]
  await context.close()
  return log
}

function differences(old, now) {
  const found = old.length === now.length ? [] : [`${old.length} moments became ${now.length}`]
  for (let i = 0; i < Math.min(old.length, now.length); i++) {
    for (const part of Object.keys(PARTS)) {
      if (old[i][part] === now[i][part]) continue
      if (part === 'picture' && isClose(old[i].small, now[i].small)) continue
      found.push(`${old[i].name}: ${PARTS[part]}${part === 'page' ? firstChange(old[i].page, now[i].page) : ''}`)
    }
  }
  return found
}

function isClose(old, now) {
  const [a, b] = [old, now].map(text => Buffer.from(text, 'base64'))
  return a.length === b.length && a.every((value, i) => Math.abs(value - b[i]) <= NOISE)
}

function firstChange(old, now) {
  let at = 0
  while (old[at] === now[at]) at++
  const around = text => text.slice(Math.max(0, at - 40), at + 60)
  return `\n    was ${around(old)}\n    now ${around(now)}`
}
