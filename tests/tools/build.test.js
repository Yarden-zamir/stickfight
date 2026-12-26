import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { VERSION } from '../../src/engine/index.js'
import { buildSite } from '../../tools/build.mjs'

const site = 'https://cheese.test'
let out, page, assets
const read = name => readFile(join(out, name), 'utf8')
before(async () => {
  out = await mkdtemp(join(tmpdir(), 'cheese-build-'))
  await buildSite({ site, out })
  page = await read('index.html')
  assets = await readdir(join(out, 'assets'))
})
after(() => rm(out, { recursive: true, force: true }))

test('the page names only files that exist, and nothing in it needs more than its policy allows', () => {
  const named = [...page.matchAll(/\/assets\/([\w.-]+)/g)].map(match => match[1])
  assert.ok(named.length > 5)
  for (const name of named) assert.ok(assets.includes(name), name)
  assert.ok(page.indexOf('Content-Security-Policy') < page.indexOf('/assets/'), 'the policy comes before what it rules')
  const [, allowed] = /script-src ([^;]*);/.exec(page)
  for (const [, code] of page.matchAll(/<script>([^]*?)<\/script>/g))
    assert.ok(allowed.includes(createHash('sha256').update(code).digest('base64')), 'the policy knows this script')
  assert.doesNotMatch(allowed, /unsafe/)
  assert.deepEqual(
    allowed.match(/https:\S+/g),
    ['https://static.cloudflareinsights.com'],
    'only the statistics of the host',
  )
  assert.doesNotMatch(page, /<script(?! src=| type="module" src=|>)|\son\w+="/, 'no other kind of script')
})

test('three.js has a file of its own, which the game does not repeat', async () => {
  const sizes = await Promise.all(
    assets.filter(name => name.endsWith('.js')).map(async name => [name, (await read(`assets/${name}`)).length]),
  )
  const [[biggest, size], ...others] = sizes.sort((x, y) => y[1] - x[1])
  assert.match(biggest, /^chunk-/)
  assert.ok(size > 400_000)
  assert.ok(others[0][1] < 400_000, others[0].join(' '))
})

test('what changes its name with its content is kept for a year, and the hero is such a file', async () => {
  assert.match(await read('_headers'), /^\/assets\/\*\n {2}Cache-Control: public, max-age=31536000, immutable\n$/)
  for (const name of assets) assert.match(name, /-[A-Z0-9]{8}\.(js|css|jpg)$/)
  const lobby = assets.find(name => /^lobby-.*css$/.test(name))
  assert.match(await read(`assets/${lobby}`), /url\("?\/assets\/hero-/)
  assert.deepEqual(JSON.parse(await read('site.json')), { site, rules: VERSION })
})
