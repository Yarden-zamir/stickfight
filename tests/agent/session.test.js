import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createSession } from '../../src/agent/session.js'
import { ORIGIN, createSite } from '../site.js'

const JAB = [{ at: 'A2', move: 'jab', out: 'right', name: "It's cheese" }]
const KICK = [{ at: 'A2', move: 'kick', out: 'right' }]

test('when the answer to the cards is lost, the same command again brings the round, also the last one', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cheese-'))
  try {
    const site = createSite()
    const plain = (url, init) => site.fetch(url, { ...init, headers: Object.fromEntries(new Headers(init?.headers)) })
    // From the lost show on, Bob hears nothing. A 400 is final, so the client does not pause and try again.
    let losing = false
    let deaf = false
    const shaky = async (url, init) => {
      const answer = deaf ? null : await plain(url, init)
      deaf ||= losing && init?.method === 'POST' && JSON.parse(init.body).kind === 'show'
      return deaf ? site.answer({ error: { message: 'gone' } }, 400) : answer
    }
    const player = (as, fetch) => createSession({ dir, as, site: ORIGIN, command: 'cheese', fetch })
    const [ann, bob] = [player('ann', plain), player('bob', shaky)]

    await ann.fight({ name: 'Ann', room: 'lost answers' })
    await bob.fight({ name: 'Bob', room: 'lost answers' })
    for (let round = 1; round <= 6; round++) {
      await ann.cards(round, KICK)
      losing = round === 1 || round === 6
      if (losing) {
        await assert.rejects(bob.cards(round, JAB, { taunt: 'Ha' }), /gone/)
        losing = deaf = false
        await ann.look() // opens the seal, so the round is fought
        const again = await bob.cards(round, JAB, { taunt: 'Ha' })
        assert.match(again.note, /already fought with these cards/)
        assert.equal(again.round_result.round, round)
        assert.equal(again.status, round === 6 ? 'done' : 'live')
        await assert.rejects(bob.cards(round, KICK), round === 6 ? /match is done/ : /this is round 2, not 1/)
      } else {
        await bob.cards(round, JAB)
        await ann.look()
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
