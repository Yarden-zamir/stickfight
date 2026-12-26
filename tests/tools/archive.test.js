import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { OLDEST, VERSION } from '../../src/engine/constants.js'
import { createIdentity, sign } from '../../src/game/protocol.js'
import { startSite } from '../site.js'

const TOOL = fileURLToPath(new URL('../../tools/archive.mjs', import.meta.url))
const HOUR = 60 * 60 * 1000

/** A site, a folder, and a `kitshn` that only writes down what it is told, and fails from the call `breaks` on. */
async function setUp(t) {
  const site = await startSite()
  const dir = await mkdtemp(join(tmpdir(), 'archive-'))
  t.after(async () => {
    site.close()
    await rm(dir, { recursive: true, force: true })
  })
  const calls = join(dir, 'calls')
  const people = await Promise.all([createIdentity(), createIdentity()])
  return {
    site,
    dir,
    async run(args, { breaks = 1e9, ...more } = {}) {
      const stub = `#!/bin/sh\n[ "$(cat "${calls}" 2>/dev/null | wc -l)" -lt ${breaks} ] || exit 1\necho "$3" >> "${calls}"\n`
      await writeFile(join(dir, 'kitshn'), stub, { mode: 0o755 })
      const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, ...more }
      return (
        await promisify(execFile)(process.execPath, [TOOL, '--site', site.origin, '--dir', dir, ...args], { env })
      ).stdout
    },
    deleted: async () =>
      (await readFile(calls, 'utf8').catch(() => ''))
        .split('\n')
        .filter(Boolean)
        .map(line => JSON.parse(line).id),
    /** A match that b gives up, or one that still runs. */
    async play(id, { rules = VERSION, over = true, ago = 5000 } = {}) {
      const [a, b] = people
      const start = Date.now() - ago
      const moves = [
        [a, { kind: 'open', at: start, name: 'Ann', key: a.key, rules, room: '' }],
        [b, { kind: 'join', name: 'Bob', key: b.key }],
        ...(over ? [[b, { kind: 'quit', seat: 'b' }]] : []),
      ]
      for (const [i, [me, move]] of moves.entries())
        site.rows.push({
          id: `${id}-${i}`,
          createdAt: start + i,
          data: await sign(me, { match: id, ...move }, site.origin),
        })
    },
  }
}
const [ONE, TWO] = ['1'.repeat(16), '2'.repeat(16)]
const DELETE = ['--delete', '--card', 'c1']

test('an older checkout neither archives nor deletes a match with newer rules', async t => {
  const { site, dir, run, deleted, play } = await setUp(t)
  await play(ONE, { rules: VERSION + 1, over: false })
  await play(TWO, { rules: VERSION + 1, over: false, ago: 2 * HOUR })
  assert.match(await run(DELETE), /newer than this checkout/)
  assert.deepEqual(await deleted(), [])
  await assert.rejects(readFile(join(dir, `${ONE}.json`)), { code: 'ENOENT' })

  site.files.set('/site.json', { site: site.origin, rules: VERSION + 1 })
  await assert.rejects(run(DELETE), error => /pull first/.test(error.stderr))

  // A site that is known not to play these rules has no such match, only somebody who says so.
  site.files.set('/site.json', { site: site.origin, rules: VERSION })
  await run(DELETE)
  assert.deepEqual((await deleted()).sort(), [`${TWO}-0`, `${TWO}-1`])
})

test('a fight by rules that nobody plays any more is not rubbish, because its rows are all that is left', async t => {
  const { site, run, deleted, play } = await setUp(t)
  await play(ONE, { rules: OLDEST - 1, ago: 2 * HOUR })
  await play(TWO, { rules: OLDEST - 1, ago: 2 * HOUR })
  site.rows.length = 4 // nobody ever joined the second one
  assert.match(await run(DELETE), new RegExp(`${ONE}: .*left alone`))
  assert.deepEqual(await deleted(), [`${TWO}-0`])
})

test('--served deletes only what is on the site and in this checkout', async t => {
  const { site, dir, run, deleted, play } = await setUp(t)
  await play(ONE)
  await play(TWO)
  site.rows.push({ id: 'junk', createdAt: Date.now() - 3 * HOUR, data: { match: '3'.repeat(16) } })
  await run([])
  for (const id of [ONE, TWO]) site.files.set(`/matches/${id}.json`, { match: id })
  await rm(join(dir, `${TWO}.json`))
  await run([...DELETE, '--served'])
  assert.deepEqual(await deleted(), [`${ONE}-0`, `${ONE}-1`, `${ONE}-2`])
})

test('a run that stops halfway leaves the end of a match, and the next one finishes it', async t => {
  const { site, run, deleted, play } = await setUp(t)
  await play(ONE)
  await run([])
  site.files.set(`/matches/${ONE}.json`, { match: ONE })
  await assert.rejects(run([...DELETE, '--served'], { breaks: 1 }))
  assert.deepEqual(await deleted(), [`${ONE}-0`], 'the open goes first')
  site.rows.shift()
  await run([...DELETE, '--served'])
  assert.deepEqual(
    await deleted(),
    [0, 1, 2].map(n => `${ONE}-${n}`),
  )
})

test('on another site, --delete wants to know the card', async t => {
  const { site, run } = await setUp(t)
  for (const more of [{}, { SITE: site.origin }])
    await assert.rejects(run(['--delete'], more), error => /needs --card/.test(error.stderr))
})
