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

const plain = site => (url, init) =>
  site.fetch(url, { ...init, headers: Object.fromEntries(new Headers(init?.headers)) })

/** Two fighters in one room of a site of their own. */
async function pair(t, names) {
  const dir = await mkdtemp(join(tmpdir(), 'cheese-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const site = createSite()
  const [ann, bob] = ['ann', 'bob'].map(as =>
    createSession({ dir, as, site: ORIGIN, command: 'cheese', fetch: plain(site) }),
  )
  await ann.fight({ name: names[0], room: 'names' })
  return { site, ann, bob, joined: await bob.fight({ name: names[1], room: 'names' }) }
}

test('only who really got a number hears that the rival has the same name', async t => {
  const own = await pair(t, ['Ann', 'Rocky II'])
  assert.equal(own.joined.you.name, 'Rocky II')
  assert.equal(own.joined.note, undefined)
  for (const [first, name, shown] of [
    ['Rocky', 'Rocky', 'Rocky II'],
    ['Rocky II', 'Rocky II', 'Rocky II II'],
  ]) {
    const { joined } = await pair(t, [first, name])
    assert.equal(joined.you.name, shown)
    assert.match(joined.note, new RegExp(`same name, so everybody sees you as ${shown}\\.`))
  }
})

test('a match that the site has put away does not send the agent round in circles', async t => {
  const { site, bob } = await pair(t, ['Ann', 'Bob'])
  await bob.quit()
  site.rows.length = 0 // the archive has it now
  for (const again of [() => bob.look(), () => bob.cards(1, JAB), () => bob.quit()])
    await assert.rejects(
      again(),
      error => /not in the ring any more/.test(error.message) && /fight --name/.test(error.next),
    )
})
