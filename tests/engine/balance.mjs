// Measures the balance of the cards. Not a test: it takes about a minute and a half on 6 processes and prints a report.
// node tests/engine/balance.mjs [seed]
//
// A plan is a whole match: six hands under the real limits (4 or 3 moves and a gate), so its boards grow like real ones.
// 1. Islands evolve plans against each other, apart from the other islands. Their best plans are the field.
// 2. In every plan of the field one card is swapped, and everything else stays: a card goes and the best other one takes
//    its place, or a card comes in where it helps most. The swap is chosen on some rivals and measured on others. The
//    same plan with and without a card meets the same rivals, so luck does not drown the difference.
// 3. The fights of the field, and matches between players who read the board of the rival, say how rounds and matches go.
import { fork } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { CARDS, KO_BONUS, ROUNDS, WEDGES, isGate, neighbours, runRound } from '../../src/engine/index.js'
import { CELLS, budget } from '../../src/engine/board.js'
import { seeded } from './helpers.js'

const PROCESSES = 6
const ISLANDS = 36
const PLAIN_ISLANDS = 12 // for every kind of board that lacks something
const POP = 40
const KEEP = 10
const RIVALS = 10 // per generation
const CHAMPIONS = 3 // plans that an island sends to the field
const MATCHES = 240
const TESTS = [
  ...['distance <= 2', 'distance > 3', 'distance >= 6', 'my_hp < opp_hp', 'my_hp <= 40', 'opp_hp <= 40'],
  ...['opp_air == true', 'my_air == true', 'lane_gap > 0', 'opp_stunned == true', 'opp_repeats >= 2'],
  ...['opp_last in block,parry', 'opp_last == charge', 'opp_last == nibble', 'opp_last == dodge'],
  ...['my_power >= 5', 'visits == 0', 'visits >= 2', 'beat >= 13', 'beat >= 15', 'my_result == hit'],
]

/** What a player may lay. A plain loop has neither gates nor a way out for a miss. */
export const LIMITS = {
  'all cards': { gates: true, misses: true },
  'no gates': { gates: false, misses: true },
  'plain loop': { gates: false, misses: false },
}

function breeder(random, { gates, misses }) {
  const chance = share => random() < share
  const pick = list => list[Math.floor(random() * list.length)]
  const side = cell => pick(SIDES_OF[cell])
  const move = at => ({ at, move: pick(CARDS), out: side(at), ...(misses && chance(0.5) && { miss: side(at) }) })
  const gate = at => ({ at, if: [{ test: pick(TESTS), go: side(at) }], else: side(at) })
  const freeCell = hand => pick(CELLS.filter(cell => !hand.some(card => card.at === cell)))

  function hand(round) {
    const laid = round === 1 ? [move('A2')] : []
    while (laid.length < budget(round)) laid.push(move(freeCell(laid)))
    if (gates && chance(0.8)) laid.push(gate(freeCell(laid)))
    return laid
  }

  /** The same card in another cell. Pipes that would leave the board turn. */
  function moved(card, at) {
    const turn = way => (SIDES_OF[at].includes(way) ? way : side(at))
    if (isGate(card)) return { at, if: card.if.map(({ test, go }) => ({ test, go: turn(go) })), else: turn(card.else) }
    return { ...card, at, out: turn(card.out), ...(card.miss && { miss: turn(card.miss) }) }
  }

  function changed(card) {
    if (chance(0.4))
      return isGate(card) ? { ...card, if: [{ ...card.if[0], test: pick(TESTS) }] } : { ...card, move: pick(CARDS) }
    if (isGate(card))
      return chance(0.5) ? { ...card, if: [{ ...card.if[0], go: side(card.at) }] } : { ...card, else: side(card.at) }
    if (misses && chance(0.5)) return { ...card, miss: chance(0.3) ? undefined : side(card.at) }
    return { ...card, out: side(card.at) }
  }

  /** One to three small changes, in any of these hands. `rounds` says for which rounds they are. */
  function child(plan, rounds = WEDGES.map((_, i) => i + 1)) {
    const hands = plan.map(cards => [...cards])
    for (let n = pick([1, 2, 3]); n > 0; n--) {
      const which = Math.floor(random() * hands.length)
      const round = rounds[which]
      const laid = hands[which]
      const i = Math.floor(random() * laid.length)
      const gateAt = laid.findIndex(isGate)
      if (chance(0.05)) hands[which] = hand(round)
      else if (gates && chance(0.1)) gateAt < 0 ? laid.push(gate(freeCell(laid))) : laid.splice(gateAt, 1)
      else if (chance(0.7)) laid[i] = changed(laid[i])
      else {
        const to = pick(CELLS)
        const j = laid.findIndex(card => card.at === to)
        const from = laid[i].at
        laid[i] = moved(laid[i], to)
        if (j >= 0 && j !== i) laid[j] = moved(laid[j], from)
      }
    }
    return hands
  }
  return { hand, child, plan: () => WEDGES.map((_, i) => hand(i + 1)), pick }
}
const SIDES_OF = Object.fromEntries(
  CELLS.map(at => [at, Object.keys(neighbours(at)).filter(way => neighbours(at)[way])]),
)

export const boardsOf = plan => plan.map((_, i) => plan.slice(0, i + 1).flat())
const points = (winner, seat) => (winner === null ? 0.5 : winner === seat ? 1 : 0)

/** The share of rounds that these boards win against others, for every round. Sides alternate. */
export function shares(boards, rivals) {
  return boards.map((board, i) => {
    let sum = 0
    rivals.forEach((rival, n) => {
      sum +=
        n % 2
          ? points(runRound(rival[i], board, i + 1).winner, 'b')
          : points(runRound(board, rival[i], i + 1).winner, 'a')
    })
    return sum / rivals.length
  })
}
const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length
const error = list => Math.sqrt(mean(list.map(value => (value - mean(list)) ** 2)) / (list.length - 1))

/** Breeds plans. They meet each other and former champions, or the boards of a `field`. */
export function breed(random, allowed, generations, field) {
  const { child, plan, pick } = breeder(random, allowed)
  const enter = plan => ({ plan, boards: boardsOf(plan) })
  let crowd = Array.from({ length: POP }, () => enter(plan()))
  let hall = []
  for (let n = 0; n < generations; n++) {
    const pool = field ?? [...crowd.slice(0, KEEP), ...hall].map(({ boards }) => boards)
    const rivals = Array.from({ length: RIVALS }, () => pick(pool))
    for (const one of crowd) one.score = mean(shares(one.boards, rivals))
    crowd.sort((one, two) => two.score - one.score)
    if (n % 5 === 4) hall = [...hall, ...crowd.slice(0, 2)].slice(-30)
    const best = crowd.slice(0, KEEP)
    crowd = [...best, ...Array.from({ length: POP - KEEP - 3 }, () => enter(child(pick(best).plan)))]
    while (crowd.length < POP) crowd.push(enter(plan()))
  }
  return crowd.slice(0, CHAMPIONS).map(({ plan }) => plan)
}

/** What a plan loses without a card and wins with one more of it, in shares of rounds. `without` is null if it has none. */
function swaps(plan, train, test) {
  const score = (plan, rivals) => mean(shares(boardsOf(plan), rivals))
  const base = score(plan, test)
  const change = replace => plan.map((hand, round) => hand.map((card, i) => replace(card, round, i) || card))
  const best = plans => {
    const top = plans.map(plan => ({ plan, score: score(plan, train) })).reduce((a, b) => (b.score > a.score ? b : a))
    return score(top.plan, test)
  }
  const spots = plan.flatMap((hand, round) => hand.flatMap((card, i) => (isGate(card) ? [] : [[round, i]])))
  return CARDS.map(move => {
    const others = CARDS.filter(other => other !== move)
    const has = plan.flat().some(card => card.move === move)
    const without =
      has && base - best(others.map(other => change(card => card.move === move && { ...card, move: other })))
    const free = spots.filter(([round, i]) => plan[round][i].move !== move)
    const more = best(free.map(([r, n]) => change((card, round, i) => round === r && i === n && { ...card, move })))
    return { without: has ? without : null, more: more - base }
  })
}

/** A player who sees the board of the rival, expects a few hands on top of it, and thinks through `tries` hands. */
function think(tools, random, mine, theirs, round, tries) {
  const guesses = Array.from({ length: 4 }, () => [...theirs, ...tools.hand(round)])
  let best = null
  for (let n = 0; n < tries; n++) {
    const hand = n < tries / 3 || !best ? tools.hand(round) : tools.child([best.hand], [round])[0]
    if (round === 1 && !hand.some(card => card.at === 'A2')) continue
    const board = [...mine, ...hand]
    const score = mean(
      guesses.map(guess => {
        const { winner, hp } = runRound(board, guess, round)
        return points(winner, 'a') * 100 + hp[0] - hp[1]
      }),
    )
    if (!best || score >= best.score) best = { hand, score }
  }
  return best.hand
}

function playMatch(random, tries, kinds) {
  const tools = kinds.map(kind => breeder(random, LIMITS[kind]))
  const boards = [[], []]
  return WEDGES.map((_, i) => {
    const hands = [0, 1].map(me => think(tools[me], random, boards[me], boards[1 - me], i + 1, tries))
    hands.forEach((hand, me) => boards[me].push(...hand))
    const { winner, ko, beats } = runRound(...boards, i + 1)
    return { winner, ko, beats: beats.length }
  })
}

const JOBS = {
  island: ({ seed, kind }) => breed(seeded(seed), LIMITS[kind], 70),
  swaps: ({ plans, train, test }) => plans.map(plan => swaps(plan, train.map(boardsOf), test.map(boardsOf))),
  matches: ({ seed, count, tries, kinds }) => {
    const random = seeded(seed)
    return Array.from({ length: count }, () => playMatch(random, tries, kinds))
  },
}

/** Runs jobs on all processes and keeps their order. */
async function runAll(jobs) {
  const results = []
  let next = 0
  const work = () =>
    new Promise((resolve, reject) => {
      const child = fork(new URL(import.meta.url), ['worker'])
      const give = () =>
        next < jobs.length ? child.send({ id: next, job: jobs[next++] }) : (child.disconnect(), resolve())
      child.on('message', ({ id, result }) => ((results[id] = result), give()))
      child.on('error', reject)
      child.on('exit', code => code && reject(new Error(`a worker stopped with ${code}`)))
      give()
    })
  await Promise.all(Array.from({ length: PROCESSES }, work))
  return results
}

const percent = value => `${Math.round(100 * value)}`.padStart(3)
const withError = list => `${percent(mean(list))} ±${percent(error(list)).trim()}`

const withFine = list => `${(100 * mean(list)).toFixed(1).padStart(5)} ±${(100 * error(list)).toFixed(1)}`

/** How often the cards are played, island by island: plans of one island are relatives and count as one. */
function usage(islands, rivals) {
  const use = {}
  for (const card of CARDS) use[card] = [1, 3, 6].map(() => [])
  for (const plans of islands)
    [1, 3, 6].forEach((round, column) => {
      const seen = plans.map(plan => {
        const board = boardsOf(plan)[round - 1]
        const fights = rivals.map(rival => runRound(board, rival[round - 1], round).beats)
        return new Set(fights.flatMap(beats => beats.map(({ a }) => a.move)))
      })
      for (const card of CARDS) use[card][column].push(mean(seen.map(moves => Number(moves.has(card)))))
    })
  return use
}

function describeRounds(islands) {
  console.log('\nHow rounds of the field go: different islands, both sides')
  console.log('round  beats  KO before 13  KO 13-16  KO overtime  points  draw | leader at 4 / 8 / 12 wins | seat a')
  for (let round = 1; round <= ROUNDS; round++) {
    const fights = []
    islands.forEach((plans, i) =>
      islands.forEach((others, j) => {
        if (i === j) return
        const [one, two] = [plans[(i + j) % CHAMPIONS], others[(i * j) % CHAMPIONS]]
        fights.push(runRound(boardsOf(one)[round - 1], boardsOf(two)[round - 1], round))
      }),
    )
    const share = test => percent(mean(fights.map(fight => Number(Boolean(test(fight))))))
    const ends = (from, to) => share(({ ko, beats }) => ko && beats.length >= from && beats.length <= to)
    const leads = beat => {
      const led = fights.filter(
        ({ winner, beats }) => winner && beats[beat - 1] && beats[beat - 1].a.hp !== beats[beat - 1].b.hp,
      )
      return percent(
        mean(led.map(({ winner, beats }) => Number(beats[beat - 1].a.hp > beats[beat - 1].b.hp === (winner === 'a')))),
      )
    }
    console.log(
      `${round}      ${mean(fights.map(({ beats }) => beats.length)).toFixed(1)}   ${ends(1, 12)}           ${ends(13, 16)}       ${ends(17, 20)}          ` +
        `${share(({ ko, winner }) => !ko && winner)}     ${share(({ winner }) => !winner)}   | ${leads(4)} / ${leads(8)} / ${leads(12)}             | ${percent(mean(fights.map(({ winner }) => points(winner, 'a'))))}`,
    )
  }
}

function matchWinner(rounds) {
  let lead = 0
  let pot = 0
  rounds.forEach(({ winner, ko }, i) => {
    const prize = WEDGES[i] + pot
    pot = winner ? 0 : prize
    if (winner) lead += (prize + (ko ? KO_BONUS : 0)) * (winner === 'a' ? 1 : -1)
  })
  return lead === 0 ? null : lead > 0 ? 'a' : 'b'
}

function describeMatches(matches) {
  const again = []
  const settled = Array(ROUNDS + 1).fill(0)
  const firstWins = []
  const chance = []
  let seatA = 0
  // The same prizes, but every round comes from another match.
  const mixed = matches.map((_, m) => WEDGES.map((_, i) => matches[(m + i * 17) % matches.length][i]))
  for (const rounds of mixed) {
    const winner = matchWinner(rounds)
    if (winner && rounds[0].winner) chance.push(Number(rounds[0].winner === winner))
  }
  for (const rounds of matches) {
    const cheese = { a: 0, b: 0 }
    let pot = 0
    let over = null
    rounds.forEach(({ winner, ko }, i) => {
      const prize = WEDGES[i] + pot
      pot = winner ? 0 : prize
      if (winner) cheese[winner] += prize + (ko ? KO_BONUS : 0)
      if (i && winner && rounds[i - 1].winner) again.push(Number(winner === rounds[i - 1].winner))
      const left = pot + WEDGES.slice(i + 1).reduce((sum, wedges) => sum + wedges + KO_BONUS, 0)
      if (!over && Math.abs(cheese.a - cheese.b) > left) over = i + 1
    })
    settled[over ?? ROUNDS]++
    const winner = matchWinner(rounds)
    seatA += points(winner, 'a')
    if (winner && rounds[0].winner) firstWins.push(Number(rounds[0].winner === winner))
  }
  console.log(`\n${matches.length} matches between equal players who read the board of the rival`)
  console.log(`seat a wins ${percent(seatA / matches.length)} %`)
  console.log(`whoever won a round wins the next one ${withError(again)} %`)
  console.log(
    `whoever won round 1 wins the match ${withError(firstWins)} %, and ${withError(chance)} % if rounds had nothing to do with each other`,
  )
  console.log(
    `settled after round ${settled
      .map((n, i) => `${i}: ${percent(n / matches.length)} %`)
      .slice(2)
      .join(', ')}`,
  )
}

async function main(seed) {
  const seeds = (count, from) => Array.from({ length: count }, (_, i) => seed * 100003 + from + i * 7919)
  const island = (kind, count) => seeds(count, 1).map(seed => ({ job: 'island', seed, kind }))
  const plainKinds = ['no gates', 'plain loop']
  const bred = await runAll([
    ...island('all cards', ISLANDS),
    ...plainKinds.flatMap(kind => island(kind, PLAIN_ISLANDS)),
  ])
  const islands = bred.slice(0, ISLANDS)
  const rivalsOf = i => islands.filter((_, j) => j !== i).map(plans => plans[0])
  const jobs = islands.map((plans, i) => ({
    job: 'swaps',
    plans,
    train: rivalsOf(i).filter((_, n) => n % 3 === 0),
    test: rivalsOf(i).filter((_, n) => n % 3),
  }))
  const games = (kinds, count, from) =>
    seeds(PROCESSES, from).map(seed => ({ job: 'matches', seed, count: count / PROCESSES, tries: 60, kinds }))
  const equal = games(['all cards', 'all cards'], MATCHES, 9)
  const uneven = games(['all cards', 'plain loop'], MATCHES / 2, 11)
  const results = await runAll([...jobs, ...equal, ...uneven])

  const swapped = results.slice(0, ISLANDS)
  const use = usage(
    islands,
    islands.map(plans => boardsOf(plans[0])),
  )
  const values = CARDS.map((card, c) => {
    const lost = swapped.map(plans => plans.map(cards => cards[c].without).filter(value => value !== null))
    return {
      card,
      without: lost.filter(list => list.length).map(mean),
      more: swapped.map(plans => mean(plans.map(cards => cards[c].more))),
    }
  })
  console.log(
    'Strong plans that play a card in round 1, 3 and 6 | what a plan loses without it | what one more brings, in % of rounds',
  )
  for (const { card, without, more } of values.toSorted((one, two) => mean(two.more) - mean(one.more)))
    console.log(card.padEnd(13), use[card].map(withError).join('   '), ' | ', withFine(without), ' | ', withFine(more))

  console.log('\nRound wins of simpler boards against the field, by round')
  plainKinds.forEach((kind, k) => {
    const some = bred.slice(ISLANDS + k * PLAIN_ISLANDS, ISLANDS + (k + 1) * PLAIN_ISLANDS)
    const rivals = islands.map(plans => boardsOf(plans[0]))
    const rounds = some.map(plans => shares(boardsOf(plans[0]), rivals))
    console.log(
      kind.padEnd(13),
      WEDGES.map((_, i) => withError(rounds.map(list => list[i]))).join('   '),
      ' all',
      withError(rounds.map(mean)),
    )
  })
  describeRounds(islands)
  describeMatches(results.slice(ISLANDS, ISLANDS + PROCESSES).flat())
  const wins = results
    .slice(ISLANDS + PROCESSES)
    .flat()
    .map(rounds => mean(rounds.map(({ winner }) => points(winner, 'a'))))
  console.log(`\nReading the rival with all cards against reading with a plain loop: ${withError(wins)} % of rounds`)
}

if (process.argv[2] === 'worker')
  process.on('message', ({ id, job }) => process.send({ id, result: JOBS[job.job](job) }))
else if (realpathSync(process.argv[1]) === import.meta.filename) await main(Number(process.argv[2] ?? 1))
