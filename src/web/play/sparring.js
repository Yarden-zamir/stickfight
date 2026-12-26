// Who a player can try a board against: the cards of the rival as last seen, or a guess of what they lay on top of them.
import { cleanCards, improvise, otherSeat, runRound } from '../../engine/index.js'
import { simulated, verdict } from './verdict.js'
import { count } from './words.js'

const GUESSES = 5 // boards per level, because one alone is luck
const POOL = 100 // hands of the player that the judges are picked from
const JUDGES = 12 // boards that a hand has to do well against
const FIRST_LOOK = 3 // judges that see every hand
const SECOND_LOOK = 15 // hands that all the judges see

/** `tries` is how many hands a guessed rival thinks through before laying the best one. */
export const LEVELS = {
  still: { name: 'Nobody', about: 'Stands still, or does what you choose', icon: 'fighter' },
  known: { name: 'Known cards', about: 'Without the ones they add now', icon: 'card' },
  easy: { name: 'Easy guess', about: 'They lay anything', icon: 'bored', tries: 1 },
  normal: { name: 'Normal guess', about: 'They think a little', icon: 'cross', tries: 30 },
  hard: { name: 'Hard guess', about: 'They think a lot', icon: 'mad', tries: 200 },
}
const LEVEL = 'still'

/** Known cards only make sense when there are some. */
export const isKnown = (match, me) => match.boards[otherSeat(me)].length > 0

export const levelFor = (match, me, wish) =>
  Object.hasOwn(LEVELS, wish) && (wish !== 'known' || isKnown(match, me)) ? wish : LEVEL

/** The same numbers for the same text, so a guess stays while the player changes cards. */
function randomFrom(text) {
  let seed = 2166136261
  for (const letter of text) seed = Math.imul(seed ^ letter.codePointAt(0), 16777619)
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** How well a board does on average: health left over, and a win counts more than any health. */
function worth(board, judges, seat, { round, rules: version }) {
  const sum = judges.reduce((total, judge) => {
    const { hp, winner } =
      seat === 'a' ? runRound(board, judge, round, { version }) : runRound(judge, board, round, { version })
    const lead = seat === 'a' ? hp[0] - hp[1] : hp[1] - hp[0]
    return total + lead + (winner === seat ? 100 : winner ? -100 : 0)
  }, 0)
  return sum / judges.length
}

function best(boards, judges, seat, match, keep) {
  const scored = boards.map(board => ({ board, score: worth(board, judges, seat, match) }))
  return scored
    .sort((one, two) => two.score - one.score)
    .slice(0, keep)
    .map(({ board }) => board)
}

/**
 * Boards that the rival may have next: their known cards and a new hand. They are made from what the rival can see,
 * so never from the cards that the player is laying now.
 */
export function guess(match, me, level) {
  const { round } = match
  const foe = otherSeat(me)
  const random = randomFrom(`${match.match} ${round} ${level}`)
  const extend = known => [...known, ...cleanCards(improvise(known, round, random), round)]
  const hands = (seat, n) => Array.from({ length: n }, () => extend(match.boards[seat]))
  const { tries } = LEVELS[level]
  if (tries === 1) return hands(foe, GUESSES)

  // A good rival expects a good hand from the player too.
  const judges = best(hands(me, POOL), hands(foe, FIRST_LOOK * 2), me, match, JUDGES)
  return Array.from({ length: GUESSES }, () => {
    const some = best(hands(foe, tries), judges.slice(0, FIRST_LOOK), foe, match, SECOND_LOOK)
    return best(some, judges, foe, match, 1)[0]
  })
}

/** Fights `mine` against every guess, and says how many it wins. The usual result comes first, so it is seen first. */
export function spar(match, me, mine, boards, puppet) {
  const foe = otherSeat(me)
  const rounds = boards.map(board =>
    simulated({ ...match, boards: { ...match.boards, [foe]: board } }, me, mine, puppet),
  )
  const wins = rounds.filter(round => round.winner === me).length
  const mostly = wins * 2 > rounds.length
  const usual = round => (round.winner === me) === mostly
  return { rounds: [...rounds.filter(usual), ...rounds.filter(round => !usual(round))], wins, mostly }
}

/** What to say about one round of a try. With `choices`, the player steered the rival on that many beats. */
export function sparText(level, { rounds, wins, mostly }, round, me, choices = 0) {
  const { result, text } = verdict(round, me)
  if (choices)
    return { result, text: `With your ${count(choices, 'choice')} for them: ${text[0].toLowerCase()}${text.slice(1)}` }
  if (level === 'known') return { result, text: `Without their new cards: ${text[0].toLowerCase()}${text.slice(1)}` }
  const told = text.replace('Nobody falls. You', 'Nobody falls, and you').split('. ')[0].replace(/\.$/, '')
  return {
    result: mostly ? 'win' : 'lose',
    text: `You beat ${wins} of ${rounds.length} ${level} guesses. In this one: ${told[0].toLowerCase()}${told.slice(1)}.`,
  }
}
