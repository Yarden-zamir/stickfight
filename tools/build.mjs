// Builds the whole site into dist/.   SITE=http://127.0.0.1:8787 node tools/build.mjs   for a local one
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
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
  await cp(from('src/web/hero.jpg'), join(out, 'hero.jpg'))
  await put('site.json', JSON.stringify({ site })) // for the archive tool, which has to check the signatures
  await put('_headers', '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n')
}

/** index.html, with every script and style it names bundled under a hashed name. */
async function page(site, out) {
  const html = await readFile(from('src/web/index.html'), 'utf8')
  const local = /\b(src|href)="\/?(?:\.\/)?([\w./-]+\.(?:js|css))"/g
  const names = [...new Set([...html.matchAll(local)].map(m => m[2]))]
  if (!names.length) throw Error('src/web/index.html names no script')
  const { metafile } = await build({
    entryPoints: names.map(name => from('src/web', name)),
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
    external: ['/hero.jpg'],
    absWorkingDir: ROOT,
    logLevel: 'warning',
  })
  const built = new Map() // source -> hashed files. A script that imports styles has a stylesheet as well.
  for (const [file, { entryPoint, cssBundle }] of Object.entries(metafile.outputs)) {
    if (entryPoint)
      built.set(relative('src/web', entryPoint), { file: basename(file), css: cssBundle && basename(cssBundle) })
  }
  const styles = [...built.values()].flatMap(b => (b.css ? [`<link rel="stylesheet" href="/assets/${b.css}">`] : []))
  const linked = html
    .replace(local, (_, attribute, name) => `${attribute}="/assets/${built.get(name).file}"`)
    .replace('</head>', () => styles.join('') + '</head>')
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
