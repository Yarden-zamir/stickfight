// In a file of its own, because the client tries for some seconds before it gives up, and files run side by side.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { player } from '../../tools/build.mjs'
import { run } from './duel.js'

test('without the network nothing is lost', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cheese-'))
  try {
    await player('http://127.0.0.1:9', dir)
    await assert.rejects(run(dir, ['fight', '--name', 'Offline Oka']), ({ answer }) => {
      assert.match(answer.error, /cannot be reached/)
      assert.match(answer.next, /same command again/)
      return true
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
