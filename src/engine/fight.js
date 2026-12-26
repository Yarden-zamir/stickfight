import {
  BEATS,
  BOO,
  CHARGE,
  HP,
  LIMIT_HP,
  LIMIT_POWER,
  NIBBLE,
  OVERTIME,
  START_TILES,
  VERSION,
  heat,
  patience,
} from './constants.js'
import { resolveAttacks, roundHalfEven } from './attacks.js'
import { Fighter, fightBy, ruleOf } from './fighter.js'
import { moveFighters } from './movement.js'

// An attack that reached the rival, or a defence that caught something. Everything else bores the crowd.
const ACTIVE = ['hit', 'blocked', 'parried', 'dodged', 'stuffed', 'parry', 'slipped']
const SUCCESS = ['hit', 'parry', 'slipped', 'healed']

/**
 * Fights one round between two clean boards. The same boards in the same round always give the same fight.
 * With `explain`, every beat also tells which cards it could have played. `version` is that of the rules of the match.
 * For a try, `puppet` steers one side: `{ seat, still, moves }`. `moves` says what it does on a beat, as `{ 3: 'jab' }`.
 * On all other beats it plays its board, or does nothing at all if it is `still`.
 */
export function runRound(cardsA, cardsB, round, { explain = false, version = VERSION, puppet = null } = {}) {
  fightBy(version)
  const a = new Fighter(cardsA, START_TILES[0], 1, round)
  const b = new Fighter(cardsB, START_TILES[1], -1, round)
  const beats = []
  for (let beat = 1; beat <= BEATS + OVERTIME && a.hp > 0 && b.hp > 0; beat++)
    beats.push(fightBeat(a, b, beat, round, { explain, puppet }))
  return { round, beats, ...outcome(a, b) }
}

/** More HP wins. After a double knockout, that is less damage beyond zero. */
function outcome(a, b) {
  const winner = a.raw === b.raw ? null : a.raw > b.raw ? 'a' : 'b'
  const down = [a, b].filter(fighter => fighter.hp === 0).length
  const result = { winner, ko: down > 0 && winner !== null, hp: [a.hp, b.hp], dealt: [a.dealt, b.dealt] }
  if (down === 2) result.beyond = [0 - a.raw, 0 - b.raw]
  return result
}

function fightBeat(a, b, beat, round, options) {
  const hot = heat(beat)
  const turns = takeTurns(a, b, beat, round, options)
  for (const { me, move } of turns) me.use(move, beat)
  moveFighters(turns)
  resolveAttacks(turns, hot)
  for (const turn of turns) {
    pleaseCrowd(turn, beat, hot)
    takeDamage(turn)
    recover(turn)
    remember(turn)
  }
  const record = { beat, a: turns[0].event, b: turns[1].event }
  if (hot > 1) record.heat = hot
  return record
}

/** Both choose at the same time. A turn is what one fighter does and suffers in this beat; `event` is its public part. */
function takeTurns(a, b, beat, round, { explain, puppet }) {
  const choose = (me, foe, seat) =>
    (puppet?.seat === seat && steer(me, foe, beat, puppet)) || me.choose(foe, beat, round, explain)
  const choices = [choose(a, b, 'a'), choose(b, a, 'b')]
  const [first, second] = choices.map(({ move, card, path, could, puppet, refused }, i) => {
    const event = { move, card, result: null, dmg: 0, path }
    if (explain) event.could = could
    if (puppet) event.puppet = true
    if (refused) event.refused = refused
    return {
      me: i ? b : a,
      foe: i ? a : b,
      move,
      rule: ruleOf(move),
      event,
      hurt: 0,
      pushed: 0,
      floored: false,
    }
  })
  first.rival = second
  second.rival = first
  return [first, second]
}

/** What a puppet does on this beat, or null when it is left to its board. The rules hold for it too. */
function steer(me, foe, beat, { still, moves = {} }) {
  const wish = moves[beat]
  if (me.stunned || (!wish && !still)) return null
  const refused = wish && wish !== 'idle' && me.whyNot(wish, foe)
  const move = !wish || refused ? 'idle' : wish
  return { move, card: null, path: [], could: [], puppet: true, refused }
}

function pleaseCrowd(turn, beat, hot) {
  const { me, move, event } = turn
  if (move === 'idle') return // nobody boos a dummy
  if (ACTIVE.includes(event.result)) {
    me.passive = 0
  } else if (move !== 'stunned') {
    me.passive++
    if (me.passive > patience(beat)) throwCheese(turn, hot)
  }
  if (me.passive) Object.assign(event, { stall: me.passive, patience: patience(beat + 1) })
}

/** Cheese stings, but only a fighter can knock a fighter out. */
function throwCheese(turn, hot) {
  const boo = Math.min(roundHalfEven(BOO * hot), turn.me.hp - turn.hurt - 1)
  if (boo <= 0) return
  turn.event.boo = boo
  turn.hurt += boo
}

function takeDamage({ me, move, event, hurt }) {
  me.dealt += event.dmg
  me.raw = me.hp - hurt
  if (move === 'nibble') {
    event.result = hurt ? 'interrupted' : 'healed'
    if (!hurt) me.raw = Math.min(HP, me.raw + NIBBLE)
  }
  me.hp = Math.max(0, me.raw)
  if (hurt || move === 'stunned') me.air = false
}

function recover({ me, move, event, hurt, floored }) {
  if (move === 'charge') me.gainPower(CHARGE)
  if (hurt && me.hp > 0 && me.hp <= LIMIT_HP && !me.limitBroken) {
    me.limitBroken = event.limit = true
    me.gainPower(LIMIT_POWER)
  }
  const wasStunned = me.stunned
  me.stunned = floored && !wasStunned && me.immune === 0
  me.immune = wasStunned ? 2 : Math.max(0, me.immune - 1)
}

function remember(turn) {
  const { me, move, event } = turn
  me.last = move
  me.result = event.result ?? 'none'
  if (move !== 'stunned') me.worked = event.worked = worked(turn)
  const { hp, x, z, air, power, stunned } = me
  Object.assign(event, { hp, x, z, air, power, stunned })
}

/** Decides whether the spark leaves through `out` or `miss`. */
function worked({ move, event, rival, hurt }) {
  if (move === 'block') return rival.event.result === 'blocked'
  if (event.result || move === 'parry' || move === 'sidestep') return SUCCESS.includes(event.result)
  return !hurt
}
