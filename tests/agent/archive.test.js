import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { ARCHIVE, freeze, indexOf, readArchive } from '../../tools/archive.mjs'
import { createLedger } from '../../src/game/ledger.js'
import { createPlayer } from '../../src/game/player.js'
import { startSite } from './site.js'

const matches = await readArchive()

test('the index belongs to the files', async () => {
  assert.deepEqual(JSON.parse(await readFile(`${ARCHIVE}index.json`, 'utf8')), indexOf(matches))
})

test('the archive holds the old matches and the demos, and nothing private', () => {
  const index = indexOf(matches)
  assert.ok(index.matches.length >= 21)
  assert.equal(index.demos.length, 6)
  for (const m of matches) {
    assert.deepEqual(freeze(m), m)
    assert.doesNotMatch(JSON.stringify(m), /"(room|login|key|salt|sig)":/)
    assert.ok(m.created > 1e12, 'milliseconds')
  }
})

test('a match from the ledger loses its room, its keys and its seals', () => {
  const fighter = { name: 'A', color: '#ff4d6d', cheese: 1, dealt: 2, ready: true, key: 'K' }
  const live = {
    match: 'f'.repeat(16),
    room: 'secret',
    seals: {},
    private: true,
    a: fighter,
    b: fighter,
    rounds: [],
    rules: 3,
  }
  const frozen = freeze(live)
  assert.equal(frozen.private, true)
  assert.deepEqual(frozen.boards, { a: [], b: [] })
  assert.doesNotMatch(JSON.stringify(frozen), /secret|key|seals/)
})

test('rows are only deleted once the site serves the frozen match', async () => {
  const site = await startSite()
  const dir = await mkdtemp(join(tmpdir(), 'archive-'))
  try {
    const calls = join(dir, 'calls')
    await writeFile(join(dir, 'kitshn'), `#!/bin/sh\necho "$*" >> "${calls}"\n`, { mode: 0o755 }) // stands in for the real one
    const tool = fileURLToPath(new URL('../../tools/archive.mjs', import.meta.url))
    const env = { ...process.env, PATH: `${dir}:${process.env.PATH}` }
    const run = async (...args) =>
      (
        await promisify(execFile)(process.execPath, [tool, '--site', site.origin, '--dir', join(dir, 'out'), ...args], {
          env,
        })
      ).stdout
    const deleted = () =>
      readFile(calls, 'utf8').then(
        text => text.trim().split('\n'),
        () => [],
      )

    const [ann, bob] = [memoryPlayer(site), memoryPlayer(site)]
    const over = await ann.start({ name: 'Ann', color: '#ff4d6d', room: 'hush' })
    await bob.start({ name: 'Bob', color: '#3ec6ff', room: 'hush' })
    await bob.quit(over)
    const live = await ann.start({ name: 'Ann', color: '#ff4d6d', room: 'on' })
    await bob.start({ name: 'Bob', color: '#3ec6ff', room: 'on' })

    assert.match(await run('--delete', '--card', 'c1'), /not on the site yet/)
    assert.deepEqual(await deleted(), [])

    const frozen = JSON.parse(await readFile(join(dir, 'out', `${over}.json`), 'utf8'))
    assert.deepEqual([frozen.winner, frozen.reason, frozen.private], ['a', 'forfeit', true])
    assert.doesNotMatch(JSON.stringify(frozen), /hush|"key"/)
    site.files.set(`/matches/${over}.json`, frozen)

    assert.match(await run(), /kitshn op site.rows_mutate/)
    assert.deepEqual(await deleted(), [], 'without --delete it only prints')
    await run('--delete', '--card', 'c1')
    const ids = (await deleted()).map(line => JSON.parse(line.replace('op site.rows_mutate ', '')).id)
    const rowsOf = id => site.rows.filter(row => row.data.match === id).map(row => row.id)
    assert.deepEqual(ids.sort(), rowsOf(over).sort())
    assert.equal(rowsOf(live).length, 2, 'the live match is not touched')
  } finally {
    site.close()
    await rm(dir, { recursive: true, force: true })
  }
})

function memoryPlayer({ origin }) {
  const kept = new Map()
  const store = {
    get: async key => kept.get(key),
    set: async (key, value) => void kept.set(key, value),
    delete: async key => void kept.delete(key),
  }
  return createPlayer({ ledger: createLedger({ origin }), store })
}
