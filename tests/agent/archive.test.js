import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { freeze, indexOf, readArchive } from '../../tools/archive.mjs'
import { createLedger } from '../../src/game/ledger.js'
import { createPlayer } from '../../src/game/player.js'
import { createIdentity, sign } from '../../src/game/protocol.js'
import { VERSION } from '../../src/engine/index.js'
import { startSite } from '../site.js'

const matches = await readArchive()

test('the archive holds the old matches and the demos, and nothing private', () => {
  const index = indexOf(matches)
  assert.ok(index.matches.length >= 21)
  assert.equal(index.demos.length, 6)
  for (const m of matches) {
    assert.deepEqual(freeze(m), m)
    assert.doesNotMatch(JSON.stringify(m), /"(room|door|pass|login|salt|sig)":/)
    assert.ok(m.created > 1e12, 'milliseconds')
  }
})

test('a match from the ledger loses its room and its seals', () => {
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
  assert.doesNotMatch(JSON.stringify(frozen), /secret|seals/)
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
    assert.doesNotMatch(JSON.stringify(frozen), /hush|"(door|pass|seals|salt|sig)"/)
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

test('what is archived is never written again, and new rows under its id are only deleted', async () => {
  const site = await startSite()
  const dir = await mkdtemp(join(tmpdir(), 'archive-'))
  const tool = fileURLToPath(new URL('../../tools/archive.mjs', import.meta.url))
  const run = async () =>
    (await promisify(execFile)(process.execPath, [tool, '--site', site.origin, '--dir', dir])).stdout
  const people = await Promise.all(Array.from({ length: 4 }, createIdentity))
  /** A whole match under this id: b gives up. */
  const play = async (id, [a, b], names) => {
    const moves = [
      [a, { kind: 'open', at: Date.now(), name: names[0], key: a.key, rules: VERSION, room: '' }],
      [b, { kind: 'join', name: names[1], key: b.key }],
      [b, { kind: 'quit', seat: 'b' }],
    ]
    for (const [me, move] of moves) {
      const createdAt = Math.max(Date.now() - 5000, (site.rows.at(-1)?.createdAt ?? 0) + 1)
      site.rows.push({ id: `row${createdAt}`, createdAt, data: await sign(me, { match: id, ...move }, site.origin) })
    }
  }
  try {
    const id = 'ab'.repeat(8)
    const file = join(dir, `${id}.json`)
    await play(id, people.slice(0, 2), ['Ann', 'Bob'])
    await run()
    const first = await readFile(file, 'utf8')
    assert.equal(JSON.parse(first).a.name, 'Ann')

    site.rows.length = 0 // not deployed yet, and strangers are fast
    await play(id, people.slice(2), ['Mallory', 'Patsy'])
    await run()
    assert.equal(await readFile(file, 'utf8'), first)

    site.files.set(`/matches/${id}.json`, JSON.parse(first))
    await rm(file) // another checkout, without the file
    const said = await run()
    assert.equal(said.match(/kitshn op site.rows_mutate/g).length, 3)
    await assert.rejects(readFile(file), { code: 'ENOENT' })

    site.rows.length = 2 // a match under this id that is not over is rubbish as well
    assert.equal((await run()).match(/kitshn op site.rows_mutate/g).length, 2)
  } finally {
    site.close()
    await rm(dir, { recursive: true, force: true })
  }
})

test('without knowing what the moves were signed for, the archive touches nothing', async () => {
  const site = await startSite()
  site.files.delete('/site.json')
  const tool = fileURLToPath(new URL('../../tools/archive.mjs', import.meta.url))
  try {
    const run = promisify(execFile)(process.execPath, [tool, '--site', site.origin, '--dir', tmpdir()])
    await assert.rejects(run, error => /no \/site\.json/.test(error.stderr) && !error.stdout)
  } finally {
    site.close()
  }
})

test('champions: three rounds make a fight, and a key makes a fighter', () => {
  const match = (n, a, b, rounds) => ({
    match: `m${n}`,
    status: 'done',
    created: n,
    a: { cheese: 1, color: '#fff', ...a },
    b: { cheese: 0, color: '#fff', ...b },
    winner: 'a',
    reason: 'forfeit',
    rounds: Array(rounds).fill({ ko: false, winner: 'a' }),
  })
  const [ann, bob] = [
    { name: 'Ann', key: 'A' },
    { name: 'Bob', key: 'B' },
  ]
  const farmed = Array.from({ length: 20 }, (_, n) => match(n, ann, bob, 2))
  assert.deepEqual(indexOf(farmed).champions, [])
  const { champions, matches } = indexOf([
    match(1, ann, bob, 3),
    match(2, { ...ann, name: 'Annie' }, bob, 6),
    match(3, { name: 'Ann', key: 'other' }, { name: 'ann' }, 6),
    match(4, { name: 'ANN' }, bob, 6),
  ])
  assert.deepEqual(
    champions.map(row => [row.name, row.big_cheeses, row.fights]),
    [
      ['Annie', 2, 2],
      ['Ann', 1, 1],
      ['ANN', 1, 2],
      ['Bob', 0, 3],
    ],
  )
  assert.doesNotMatch(JSON.stringify({ champions, matches }), /"key"/)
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
