// What the mice shout about. They react to what just happened, so nothing here may give away a beat that has not been seen yet.
import { BEATS, ROUNDS, isMeltdown, isOvertime, otherSeat } from '../../../engine/index.js'
import { drawWeighted } from '../lib/math.js'
import { LINES, PASSING, PLACE, STALLING } from './remark-lines.js'

export { STALLING }

const SIDES = ['a', 'b']
const GUARDS = ['block', 'parry']

/**
 * All topics that fit after beat i of round ri, as { w, side, key, lines }. i is -1 before the first beat.
 * w is the weight, and 1 is always worth saying. side: whose fans say it. n: the names of both fighters.
 * mood: how cross the crowd is with each. scene: which arena. passing: which event is on behind the fight, or null.
 * The caller picks one topic and a line nobody has heard yet.
 */
export function remarks({ rounds, ri, i, n, move, mood, scene, passing }) {
  const round = rounds[ri]
  const beat = round.beats[i]
  const topics = []

  /** about: the fighter who is {N} in the lines. */
  function say(key, w, side, { about = 'a', lines = LINES[key] } = {}) {
    const words = { N: n[about], O: n[otherSeat(about)], move: beat && move(beat[about].move) }
    topics.push({ key, w, side, lines: lines.map(line => line.replace(/\{(\w+)\}/g, (_, word) => words[word])) })
  }
  const sayPlace = w => say('place', w, null, { lines: [...PLACE[scene], ...LINES.place] })

  if (i < 0) {
    beforeRound(rounds.slice(0, ri), say)
    sayPlace(0.5)
    return topics
  }
  if (!beat) return topics
  if (i === round.beats.length - 1) {
    afterRound(round, say)
    return topics
  }
  for (const side of SIDES) aboutFighter({ round, i, side, mood: mood[side] }, say)
  aboutFight(beat, i, say)
  if (PASSING[scene]?.[passing]) say('passing', 0.55, null, { lines: PASSING[scene][passing] })
  if (!beat.a.dmg && !beat.b.dmg) {
    sayPlace(0.3)
    say('small talk', 0.28, null)
  }
  return topics
}

function beforeRound(before, say) {
  const wins = side => before.filter(({ winner }) => winner === side).length
  const lead = wins('a') - wins('b')
  const behind = lead > 0 ? 'b' : 'a'
  const last = before.at(-1)
  say('start', 0.8, null)
  if (last?.winner) {
    const loser = otherSeat(last.winner)
    say('again', 0.7, loser, { about: loser })
    say('ahead', 0.6, last.winner, { about: last.winner })
  }
  if (last && !last.winner) say('after draw', 0.8, null)
  if (Math.abs(lead) > 1) say('one-sided', 0.7, behind, { about: behind })
  if (before.length === ROUNDS - 1) say('last round', 0.95, null)
  if (before.length > 2 && !lead) say('even', 0.75, null)
}

function afterRound({ beats, winner, ko }, say) {
  if (!ko) return say('points', 1, null)
  if (!winner) return say('double', 1, null)
  const loser = otherSeat(winner)
  const about = { about: winner }
  const { hp } = beats.at(-1)[winner]
  const lowest = Math.min(...beats.map(beat => beat[winner].hp))
  say('ko', 1, winner, about)
  if (hp >= 75) say('easy', 1, winner, about)
  if (hp <= 12) say('narrow', 1, winner, about)
  if (beats.length <= 7) say('fast', 0.97, null)
  if (lowest < 30 && beats.some(beat => beat[loser].hp - beat[winner].hp > 35)) say('comeback', 1, winner, about)
}

/** How many beats in a row, up to beat i, something was true of a fighter. */
function inARow(beats, i, side, isTrue) {
  let count = 0
  while (i - count >= 0 && isTrue(beats[i - count][side])) count++
  return count
}

function aboutFighter({ round: { beats }, i, side, mood }, sayTopic) {
  const event = beats[i][side]
  const reply = beats[i][otherSeat(side)]
  const rival = otherSeat(side)
  const say = (key, w, whose, more) => sayTopic(key, w, whose, { about: side, ...more })

  if (event.boo) return say('thrown', 1, null)
  if (mood.level === 3) return say('warning', 1, null)
  if (mood.level === 2) return say('bored', 0.95, null, { lines: [...LINES.bored, ...(STALLING[event.move] || [])] })

  if (event.limit) say('limit', 0.92, side)
  if (event.hp > 0 && event.hp <= 15 && reply.dmg) say('nearly out', 0.88, side)
  if (reply.dmg && event.hp > 0 && event.hp <= 35 && reply.hp >= 80) say('beaten', 0.6, side)
  if (event.splat) say('wall', 0.75, null)
  if (event.result === 'hit') aboutHit({ beats, i, side, event, reply }, say)
  if (side === 'a' && event.result === 'hit' && reply.result === 'hit') say('trade', 0.7, null)
  if (side === 'a' && event.result === 'whiff' && reply.result === 'whiff') say('both miss', 0.8, null)
  if (event.result === 'whiff') aboutMiss({ beats, i, side, event }, say)
  if (event.result === 'stuffed') say('stuffed', 0.5, rival)
  if (event.result === 'parry') say('parry', 0.85, side)
  if (event.result === 'dodged') say('dodge', 0.5, rival)
  if (event.result === 'slipped' || reply.result === 'slipped')
    say('slip', 0.5, event.result === 'slipped' ? side : rival)
  if (event.result === 'blocked') say('block', 0.4, rival)
  if (event.result === 'healed') say('snack', 0.65, null)
  if (event.result === 'interrupted') say('snack lost', 0.75, null)
  if (event.stunned && event.hp > 0) say('down', 0.4, rival)
  const same = ['stunned', 'idle'].includes(event.move) ? 0 : inARow(beats, i, side, ({ move }) => move === event.move)
  if (same === 3) say('same move', 0.6, null)
  if (same >= 4) say('same move forever', 0.8, null)
  if (event.move === 'fly' && event.air) say('fly', 0.4, side)
  if (event.move === 'charge') say('charge', 0.3, side)
  if (event.power >= 8) say('power', 0.55, side)
  if (event.tired) say('tired', 0.35, null)
}

function aboutHit({ beats, i, side, event, reply }, say) {
  const { dmg, move } = event
  const streak = inARow(beats, i, side, ({ result }) => result === 'hit')
  if (i > 0 && !beats.slice(0, i).some(beat => beat.a.dmg || beat.b.dmg)) say('first blood', 0.85, side)
  if (streak === 3) say('streak', 0.9, side)
  if (streak >= 4) say('long streak', 0.95, side)
  if (dmg >= 40) say('monster', 0.97, side)
  else if (dmg >= 24) say('big hit', 0.9, side)
  if (LINES['hit ' + move]) say('hit ' + move, dmg >= 14 ? 0.6 : 0.4, side)
  if (event.flank) say('flank', 0.55, side)
  if (event.dive) say('dive', 0.6, side)
  if (move === 'grab' && GUARDS.includes(reply.move)) say('guard broken', 0.7, side)
  if (dmg > 0 && dmg <= 4) say('tickle', 0.5, null)
  if (reply.move === 'charge') say('caught charging', 0.65, side)
}

/** The fans of the other one enjoy a miss most. */
function aboutMiss({ beats, i, side, event }, say) {
  const rival = otherSeat(side)
  const misses = inARow(beats, i, side, ({ result }) => result === 'whiff')
  if (event.move === 'fondue') say('beam miss', 0.96, rival)
  else if (misses >= 2) say('miss again', 0.75, rival)
  else say('miss', 0.45, rival)
}

function aboutFight({ a, b }, i, say) {
  const best = Math.max(a.hp, b.hp)
  const gap = Math.abs(a.x - b.x)
  const next = i + 2 // the coming beat, counted from 1
  if (best > 0 && best <= 30) say('knife edge', 0.9, null)
  else if (i > 5 && Math.abs(a.hp - b.hp) <= 4) say('close', 0.5, null)
  if (gap >= 7) say('far', 0.45, null)
  if (gap <= 1 && !a.dmg && !b.dmg) say('nose', 0.45, null)
  if (isMeltdown(next) && !isMeltdown(next - 1)) say('meltdown', 0.93, null)
  if (isOvertime(next) && next - 1 === BEATS) say('overtime', 1, null)
}

/** The same line about the other fighter is still the same line. */
export const plain = (line, n) =>
  line
    .split(n.a)
    .join('*')
    .split(n.b)
    .join('*')
    .toLowerCase()
    .replace(/[^a-z*|]+/g, ' ')
    .trim()

/** Topics this loud always win. */
const LOUD = 0.85

/**
 * Chooses one topic and one of its lines: the loudest topics always win, the rest take turns by weight.
 * said: lines of this match, never repeated. heard: from earlier matches in this browser, avoided while there is anything else.
 * When a topic has run dry the crowd says something else, or nothing.
 */
export function choose(topics, roll, said, heard, n) {
  const fresh = (...used) =>
    topics
      .map(topic => ({
        ...topic,
        w: topic.w - (said.has('#' + topic.key) ? 0.12 : 0),
        lines: topic.lines.filter(line => !used.some(lines => lines.has(plain(line, n)))),
      }))
      .filter(({ lines }) => lines.length)
  const loudest = pool => Math.max(...pool.map(({ w }) => w))
  const unsaid = fresh(said)
  const unheard = fresh(said, heard)
  const pool = unheard.length && loudest(unheard) >= loudest(unsaid) - 0.06 ? unheard : unsaid
  if (!pool.length) return null
  const top = loudest(pool)
  const near = pool.filter(({ w }) => w >= top - (top >= LOUD ? 0.06 : 0.32))
  const topic = drawWeighted(
    near.map(topic => [topic, topic.w ** 2]),
    roll(),
  )
  const line = topic.lines[Math.floor(roll() * topic.lines.length)]
  const [text, reply] = line.split('|')
  return { ...topic, line, id: plain(line, n), text, reply }
}
