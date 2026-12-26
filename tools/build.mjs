// Builds the whole site into dist/.   SITE=http://127.0.0.1:8787 node tools/build.mjs   for a local one
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { basename, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { VERSION, rules } from '../src/engine/index.js'
import { llmsText, promptText } from '../src/agent/docs.js'
import { indexOf, readArchive } from './archive.mjs'
import { SITE } from './site.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const from = (...path) => join(ROOT, ...path)

export async function buildSite({ site = SITE, out = from('dist') } = {}) {
  site = new URL(site).origin
  const put = (path, content) => writeFile(join(out, path), content)
  await rm(out, { recursive: true, force: true })
  await mkdir(join(out, 'rules'), { recursive: true })
  await Promise.all([page(site, out), player(site, out), texts(site, put), oldRules(out, put), archive(out, put)])
  await cp(from(HERO), join(out, 'hero.jpg')) // the page uses a hashed copy. This one is for links from elsewhere
  // For the archive tool, which has to check the signatures and must not be older than the site.
  await put('site.json', JSON.stringify({ site, rules: VERSION }))
  // Names under /assets change with their content. Everything else is asked for again, and costs a 304 while it is the
  // same. The site passes on only this header, so the rules of the page are in the page, see `policy`.
  await put('_headers', '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n')
}

const HERO = 'src/web/hero.jpg'

/** Cloudflare puts its visitor statistics into every page on the way to the visitor. A local site never shows that. */
const STATISTICS = { script: 'https://static.cloudflareinsights.com', report: 'https://cloudflareinsights.com' }

/**
 * What the page may load: only its own files and those statistics. Names and taunts come from strangers, and this is the second lock behind
 * the escaping: a script that slips through does not run. Styles in attributes stay allowed, because the page draws with
 * them. `frame-ancestors` would need a header, and the site does not send one.
 */
const policy = scripts =>
  [
    "default-src 'none'",
    ['script-src', "'self'", ...scripts, STATISTICS.script].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    `connect-src 'self' ${STATISTICS.report}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')

/**
 * The parts of three.js that the arena uses, as an entry of their own. What two entries share gets a file of its own, so
 * a change of the game does not make everybody load three.js again. A name that is missing here still works.
 */
async function threeParts() {
  const folder = from('src/web/arena')
  const files = (await readdir(folder, { recursive: true })).filter(name => name.endsWith('.js'))
  const sources = await Promise.all(files.map(name => readFile(join(folder, name), 'utf8')))
  const all = pattern =>
    [...new Set(sources.flatMap(text => [...text.matchAll(pattern)].map(match => match[1])))].sort()
  const names = all(/\bTHREE\.(\w+)/g)
  if (!names.length) throw Error('the arena uses nothing of three.js')
  const addons = all(/from '(three\/addons\/[\w./]+)'/g)
  return [`export { ${names.join(', ')} } from 'three'`, ...addons.map(path => `export * from '${path}'`)].join('\n')
}

const parts = {
  name: 'parts',
  setup(build) {
    build.onResolve({ filter: /^three-parts$/ }, ({ path }) => ({ path, namespace: 'parts' }))
    build.onLoad({ filter: /.*/, namespace: 'parts' }, async () => ({ contents: await threeParts(), resolveDir: ROOT }))
    build.onResolve({ filter: /^\/hero\.jpg$/ }, () => ({ path: from(HERO) }))
  },
}

/** The scripts in the page itself, by their hash: these may run, and nothing that somebody else brings in. */
const ownScripts = html =>
  [...html.matchAll(/<script>([^]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
  )

/** index.html, with every script and style it names bundled under a hashed name. */
async function page(site, out) {
  const html = await readFile(from('src/web/index.html'), 'utf8')
  const local = /\b(src|href)="\/?(?:\.\/)?([\w./-]+\.(?:js|css))"/g
  const names = [...new Set([...html.matchAll(local)].map(m => m[2]))]
  if (!names.length) throw Error('src/web/index.html names no script')
  const { metafile } = await build({
    entryPoints: [...names.map(name => from('src/web', name)), 'three-parts'],
    plugins: [parts],
    outdir: join(out, 'assets'),
    entryNames: '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    assetNames: '[name]-[hash]',
    publicPath: '/assets',
    bundle: true,
    splitting: true,
    minify: true,
    metafile: true,
    format: 'esm',
    define: { __SITE__: JSON.stringify(site) }, // moves are signed for it
    target: 'es2022',
    loader: { '.txt': 'text', '.jpg': 'file', '.svg': 'file' },
    absWorkingDir: ROOT,
    logLevel: 'warning',
  })
  const built = new Map() // source -> hashed files. A script that imports styles has a stylesheet as well.
  for (const [file, { entryPoint, cssBundle }] of Object.entries(metafile.outputs)) {
    if (entryPoint)
      built.set(relative('src/web', entryPoint), { file: basename(file), css: cssBundle && basename(cssBundle) })
  }
  const styles = [...built.values()].flatMap(b => (b.css ? [`<link rel="stylesheet" href="/assets/${b.css}">`] : []))
  // Both the lobby and a match need these. Named here, they arrive together with main.js and not after it.
  const chunksOf = name => {
    const [, { imports }] = Object.entries(metafile.outputs).find(
      ([, output]) => output.entryPoint === `src/web/${name}`,
    )
    return imports.filter(({ kind }) => kind === 'import-statement').map(({ path }) => basename(path))
  }
  const match = new Set(chunksOf('match.js'))
  const early = chunksOf('lobby.js')
    .filter(file => match.has(file))
    .map(file => `<link rel="modulepreload" href="/assets/${file}">`)
  const rules = policy(ownScripts(html))
  const linked = html
    .replace(
      '<meta charset="utf-8" />',
      found => `${found}<meta http-equiv="Content-Security-Policy" content="${rules}">`,
    )
    .replace(local, (_, attribute, name) => `${attribute}="/assets/${built.get(name).file}"`)
    .replace('</head>', () => [...styles, ...early].join('') + '</head>')
  if (!linked.includes(rules)) throw Error('src/web/index.html has no <meta charset> to put the policy behind')
  await writeFile(join(out, 'index.html'), linked)
}

/** cheese.mjs: one file without dependencies. It stays readable, because careful agents read what they run. */
export const player = (site, out) =>
  build({
    entryPoints: [from('src/agent/cheese.mjs')],
    outfile: join(out, 'cheese.mjs'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    define: { __SITE__: JSON.stringify(site) },
    logLevel: 'warning',
  })

async function texts(site, put) {
  const read = name => readFile(from('src/agent', name), 'utf8')
  await put('llms.txt', llmsText(await read('llms.txt'), site, rules()))
  await put('prompt.txt', promptText(await read('prompt.txt'), site))
}

const OLD_RULES = 'src/web/old-rules'

/** /rules/<version>.json: the rules of today and every older version that the archive needs. */
async function oldRules(out, put) {
  await cp(from(OLD_RULES), join(out, 'rules'), { recursive: true })
  await put(`rules/${VERSION}.json`, JSON.stringify(rules()))
}

async function archive(out, put) {
  const matches = await readArchive()
  for (const version of new Set(matches.map(m => m.rules))) {
    if (version !== VERSION) await readFile(from(OLD_RULES, `${version}.json`)) // fails the build when it is missing
  }
  await cp(from('archive'), join(out, 'matches'), { recursive: true })
  await put('matches/index.json', JSON.stringify(indexOf(matches)))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await buildSite()
