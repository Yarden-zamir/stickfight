import { KIND, NAMES, esc, title } from './names.js'

const pct = x => Math.round(x * 100) + '%'

/** Every rule card, as [icon, title, text] of the rules it is read with. */
export const GLOSSARY = {
  hp: r => [
    'hp',
    'Health',
    `Every round starts at ${r.start.hp}. At 0 you are knocked out. If nobody falls, more health wins the round.`,
  ],
  power: r => [
    'power',
    'Power',
    `Every level adds ${pct(r.power.damage_per_level)} damage. Each round starts one level higher than the last. ${title('charge')} and a limit break add more. On screen 1k is the first level and ${r.power.max + 1}k the highest.`,
  ],
  distance: r => [
    'distance',
    'Distance',
    `Tiles between the two fighters, from 1 to ${r.start.arena - 1}. A round starts at ${r.start.distance}. An attack needs its range to cover the distance.`,
  ],
  lane: r => [
    'lane',
    'Lanes',
    `The ring has ${r.start.lanes} lanes, side by side. Most attacks only reach the same lane. The lane gap says how many lanes apart the fighters are. ${title('sidestep')} leaves the lane for this beat: every attack goes to where the rival stood. A hit from another lane is a flank.`,
  ],
  air: () => [
    'air',
    'Flying',
    `After ${title('fly')} a fighter stays up until they attack, a hit or a stun. From the ground only ${title('uppercut')}, ${title('cheese_throw')} and ${title('fondue')} reach a flier.`,
  ],
  height: () => [
    'height',
    'Height',
    `An attack lands if it hits a height the target is at and does not guard. On the ground a fighter is low and in the middle. In the air, only high. The lit bars show what a move hits, blue bars what it guards.`,
  ],
  beat: r => [
    'beat',
    'Beat',
    `One turn: both fighters play one card at the same time. A round has ${r.beats_per_round} beats. The last ones are the meltdown.`,
  ],
  round: r => [
    'round',
    'Round',
    `A match has ${r.rounds} rounds. Before each one, both players secretly add cards: ${r.cards_per_round.first} in the first round, then ${r.cards_per_round.later}, and one free gate every time. Health and positions start over, the boards stay.`,
  ],
  wall: () => ['wall', 'Room behind', `Free tiles between a fighter and the wall. The wall stops a push.`],
  stunned: () => [
    'stunned',
    'Down',
    `A fighter who is down loses the next beat. ${title('sweep')} does this. Afterwards nobody can be put down again for two beats.`,
  ],
  last: () => [
    'last',
    'Last move',
    'The move this fighter played on the beat before. Gates use it to react, for example to a guard.',
  ],
  result: () => [
    'result',
    'Last result',
    'How the last beat went for this fighter: hit, blocked, parried, dodged, slipped, stuffed, whiff, healed or interrupted.',
  ],
  whiff: () => [
    'result',
    'Miss',
    'The attack reached nobody: out of range, in the wrong lane or at the wrong height. A miss is a passive beat, so it annoys the crowd.',
  ],
  repeats: () => [
    'repeats',
    'Repeats',
    'How many beats in a row this fighter used the same move. Repeated moves wear out, and a gate can wait for the pattern.',
  ],
  visits: () => [
    'visits',
    'Visits',
    'How often the spark came through this gate before, this round. Zero makes an opening, a high number a change of plan.',
  ],
  lead: () => ['hp', 'Health lead', 'Health of this fighter minus health of the rival. Below zero means behind.'],
  damage: () => ['damage', 'Damage', `Base damage of a hit. Power and the meltdown raise it, wear lowers it.`],
  range: () => [
    'range',
    'Range',
    'The greatest distance in tiles at which the attack lands. Close attacks lunge one tile further.',
  ],
  speed: () => [
    'speed',
    'Speed',
    'If both attacks land, the faster one lands first. The slower one then does half damage without push or knockdown, or nothing at all if the first was a knockout. Equal speed: both land in full.',
  ],
  stuffed: () => [
    'speed',
    'Stuffed',
    `An attack that never came out, because a faster one landed first and knocked its fighter out.`,
  ],
  push: () => ['push', 'Push', `Tiles the target flies back.`],
  uses: () => [
    'card',
    'Uses',
    'How often a fighter can play this move in one round. After that the spark passes the card by.',
  ],
  guard: () => [
    'shield',
    'Guard',
    `${title('block')}, ${title('parry')} and ${title('dodge')}. A guard cannot follow another guard, and it only faces forward, so a flank goes around it.`,
  ],
  flank: () => ['flank', 'Flank', `A hit from another lane. It goes around a guard.`],
  dive: () => [
    'dive',
    'Dive',
    'Any attack ends the flight: the fighter comes down first, then it lands. A close attack covers 2 tiles on the way.',
  ],
  wear: r => [
    'wear',
    'Tired',
    `A move needs ${r.fresh} beats of rest between two uses. Too soon, it does half its damage, and a quarter if it keeps going. A loop of ${r.fresh + 1} different moves stays fresh.`,
  ],
  late: () => [
    'speed',
    'Second to land',
    'Both attacks landed, and the faster one came first. The slower one does half its damage and does not push or knock down.',
  ],
  limit: r => [
    'power',
    'Limit break',
    `The first time in a round that damage leaves a fighter at ${r.power.limit_break_hp} health or less, they gain ${r.power.limit_break_power} power, and their hair turns gold.`,
  ],
  meltdown: r => [
    'meltdown',
    'Meltdown',
    `From beat ${r.meltdown.first_beat} all damage grows: ×${r.meltdown.damage.join(', ×')}. The crowd forgives ${r.meltdown.patience} passive beat instead of ${r.patience}. If both still stand, overtime follows.`,
  ],
  overtime: r => [
    'meltdown',
    'Overtime',
    `Up to ${r.meltdown.overtime_beats} more beats at ×${r.meltdown.overtime_damage} damage. The crowd forgives nothing any more. Only if nobody falls here does more health decide.`,
  ],
  crowd: r => [
    'crowd',
    'The crowd',
    `It hates stalling. It forgives ${r.patience} passive beats in a row, then throws cheese for ${r.boo} damage on every further one. In the meltdown it forgives ${r.meltdown.patience}, in overtime none. Cheese hurts but never knocks anyone out. Reaching the rival with an attack calms it, even through a guard.`,
  ],
  ko: r => [
    'ko',
    'Knockout',
    `Health at 0 ends the round at once and earns ${r.ko_bonus} extra wedge. If both fall together, the one with less damage beyond zero wins.`,
  ],
  wedge: r => [
    'wedge',
    'Cheese wedges',
    `The score. The rounds pay ${r.wedges_by_round.join(', ')} wedges, and a knockout pays ${r.ko_bonus} more. A draw carries its wedges over to the next round.`,
  ],
  crown: r => [
    'crown',
    'The Big Cheese',
    `Whoever holds more wedges after ${r.rounds} rounds takes it home. A tie goes to the fighter who dealt more damage.`,
  ],
  gate: r => [
    'gate',
    'Gate',
    `A junction for the spark. It checks up to ${r.board.max_branches} conditions from top to bottom and takes the first that is true, otherwise the red way. A gate costs no beat and no card: everybody gets a free one each round.`,
  ],
  card: () => [
    'card',
    'Move card',
    'One move of the fighter. The spark plays it, waits there for the beat and leaves by the green pipe. With a red pipe too, it leaves there when the move did not work.',
  ],
  spark: () => [
    'spark',
    'Spark',
    'The spark runs through the pipes. On every beat it leaves its card, passes gates, and stops at the first move that is possible right now.',
  ],
  pipe: () => [
    'push',
    'Pipe',
    'The way out of a card. Green is taken when the move worked, red when it did not. Numbers belong to the conditions of a gate. A dashed pipe leads nowhere, so the spark goes back to START.',
  ],
  start: () => [
    'start',
    'START',
    `The spark starts here. If it finds no playable card, it comes back and the fighter plays ${title('scrap')}.`,
  ],
  pile: () => [
    'card',
    'Covered cards',
    'Cards are never removed, but a new one may be laid on top of an old one. Only the top card counts.',
  ],
  next: () => [
    'spark',
    'What can come next',
    'Every move the pipes allow for the coming beat, before the gates decide. Scrap in this list means that one of the ways holds no possible move, so the spark would return to START.',
  ],
}
/** The card that explains a field: the one of its icon, unless named here. */
const FIELD_CARDS = { my_wall: 'wall', opp_wall: 'wall', hp_lead: 'lead', lane_gap: 'lane' }
export const cardOf = (field, symbol) => FIELD_CARDS[field] || symbol

/** Words in a text that have a card of their own. */
const TERMS = [
  ['limit break', 'limit'],
  ['heights?|low|high', 'height'],
  ['the wall|walls?', 'wall'],
  ['covered', 'pile'],
  ['health|HP', 'hp'],
  ['power', 'power'],
  ['distance|tiles?', 'distance'],
  ['lanes?|lane gap', 'lane'],
  ['fliers?|flying|flight|airborne|in the air|out of the air', 'air'],
  ['meltdown', 'meltdown'],
  ['overtime', 'overtime'],
  ['beats?', 'beat'],
  ['rounds?', 'round'],
  ['stunned|stuns?|down loses', 'stunned'],
  ['whiffs?|miss|passive', 'whiff'],
  ['damage', 'damage'],
  ['range', 'range'],
  ['speed|faster|fastest', 'speed'],
  ['stuffed|stuffs?', 'stuffed'],
  ['pushed|pushes', 'push'],
  ['guards?', 'guard'],
  ['flank', 'flank'],
  ['dives?', 'dive'],
  ['wear', 'wear'],
  ['crowd', 'crowd'],
  ['knocked out|knockout', 'ko'],
  ['wedges?', 'wedge'],
  ['gates?', 'gate'],
  ['spark', 'spark'],
  ['pipes?', 'pipe'],
  ['START', 'start'],
  ...Object.keys(NAMES)
    .filter(m => KIND[m])
    .flatMap(m => [
      [title(m).replace(/[!]/g, '!?'), 'move:' + m],
      [m, 'move:' + m],
    ]),
]
/** Turns every rule word into a link to its own card, once per card. more: further words, as in TERMS. */
export function createLinker(more = []) {
  const terms = [...TERMS, ...more]
  const byLength = terms.map(([words], i) => [words, i]).sort((a, b) => b[0].length - a[0].length)
  const any = byLength.map(([words, i]) => `(?<t${i}>${words})`).join('|')
  const find = new RegExp(`(?<![\\w-])(?:${any})(?![\\w])`, 'gi')

  /** self: the card that shows the text, which needs no link to itself. */
  return function link(text, self) {
    const used = new Set([self])
    return esc(text).replace(find, (word, ...rest) => {
      const [group] = Object.entries(rest.at(-1)).find(([, found]) => found !== undefined)
      const key = terms[group.slice(1)][1]
      const name = key.startsWith('move:') ? title(key.slice(5)) : word
      if (used.has(key)) return name
      used.add(key)
      return `<button class="tl" data-t="${key}">${name}</button>`
    })
  }
}
