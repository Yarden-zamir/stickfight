import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanCards, improvise, runRound } from '../../src/engine/index.js'
import { compose, dice, split } from '../../src/web/arena/fight/score.js'

const SEATS = ['a', 'b']
const sum = (list, wanted) => list.filter(wanted).reduce((total, contact) => total + contact.n, 0)

/** Rounds of whole matches between two boards of random legal cards. */
function* rounds(matches) {
  const random = dice('score test')
  for (let match = 0; match < matches; match++) {
    let boards = [[], []]
    for (let round = 1; round <= 6; round++) {
      boards = boards.map(board => [...board, ...cleanCards(improvise(board, round, random), round)])
      yield { beats: runRound(boards[0], boards[1], round).beats, seed: `${match},${round}` }
    }
  }
}

test('the contacts of a beat add up to what the engine decided', () => {
  let beats = 0
  for (const { beats: list, seed } of rounds(30))
    list.forEach((beat, i) => {
      const score = compose(beat, `${seed},${i}`)
      beats++
      for (const seat of SEATS) {
        assert.equal(
          sum(score.list, c => c.by === seat),
          beat[seat].dmg,
          `${beat[seat].move} of ${seat} in ${seed},${i}`,
        )
        assert.equal(
          sum(score.list, c => c.by === 'crowd' && c.to === seat),
          beat[seat].boo || 0,
        )
      }
      assert.ok(
        score.list.every(c => c.t <= score.end),
        'nothing lands after the end',
      )
      assert.deepEqual(compose(beat, `${seed},${i}`), score, 'the same beat gives the same score')
      if (!score.both) return
      const times = seat => score.list.filter(c => c.by === seat && c.kind === 'hit').map(c => c.t)
      const second = score.first === 'a' ? 'b' : 'a'
      assert.ok(Math.min(...times(second)) > Math.max(...times(score.first)), 'a trade is one blow after the other')
    })
  assert.ok(beats > 1000, `only ${beats} beats`)
})

test('damage is split into whole numbers that add up', () => {
  for (let damage = 1; damage < 60; damage++) {
    const parts = split(damage, [2, 2, 2, 4])
    assert.equal(
      parts.reduce((a, b) => a + b),
      damage,
    )
    assert.ok(parts.every(n => n > 0 && Number.isInteger(n)))
  }
  assert.deepEqual(split(0, [1, 1]), [0])
})
