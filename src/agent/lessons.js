// What `round_result` adds for agents to the notes that everybody gets: why the HP went the way they did.
import { exitName, isPassedGate } from './beats.js'

const sum = (list, value) => list.reduce((total, item) => total + value(item), 0)
const taken = ({ you, opponent }) => opponent.dmg + (you.boo ?? 0)
const trade = beats => `dealt ${sum(beats, beat => beat.you.dmg)}, took ${sum(beats, taken)}`

/** `beats` name `you` and `opponent`, like those of `simulate`. */
export function lessons(beats) {
  return [
    ...gates(beats),
    ...weakened(beats, 'you', 'Your'),
    ...weakened(beats, 'opponent', 'Their'),
    ...meltdown(beats),
  ]
}

/** For every gate, where each of its exits led and what came of it. */
function gates(beats) {
  const seen = new Map()
  for (const beat of beats) {
    const { path, move, at_cell } = beat.you
    path.forEach((stop, i) => {
      if (!isPassedGate(stop)) return
      const next = path[i + 1].at
      const way = `${exitName(stop.exit)} to ${next === at_cell ? `${at_cell} ${move}` : next}`
      const ways = seen.get(stop.at) ?? seen.set(stop.at, new Map()).get(stop.at)
      ways.set(way, [...(ways.get(way) ?? []), beat])
    })
  }
  return [...seen].map(([at, ways]) => {
    const list = [...ways].sort().map(([way, played]) => `${way} ${played.length}x (${trade(played)})`)
    return `Gate ${at}: ${list.join('; ')}.`
  })
}

/** Hits that did half the damage or less, and why: `worn` and `late` as llms.txt explains them. */
function weakened(beats, side, whose) {
  const hits = beats.map(beat => beat[side])
  const say = (factor, word) => {
    const weak = hits.filter(({ calc }) => calc?.by[factor])
    const cards = new Set(weak.map(({ move, at_cell }) => `${at_cell ?? 'START'} ${move}`))
    return weak.length ? [`${weak.length} ${word} (${[...cards].join(', ')})`] : []
  }
  const reasons = [...say('wear', 'worn'), ...say('late', 'late')]
  return reasons.length ? [`${whose} weak hits: ${reasons.join(', ')}.`] : []
}

function meltdown(beats) {
  const hot = beats.filter(({ heat }) => heat)
  if (!hot.length) return []
  return [
    `Before the meltdown you ${trade(beats.filter(({ heat }) => !heat))}. From beat ${hot[0].beat} on you ${trade(hot)}.`,
  ]
}
