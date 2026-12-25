import { FIELD } from './conditions.js'
import { KIND, NAMES, esc, title } from './names.js'

const pct = x => Math.round(x * 100) + '%'

/** Stands in until the rules have arrived. */
export const NONE = {
  power: {},
  start: {},
  meltdown: { damage: [] },
  cards_per_round: {},
  moves: {},
  wedges_by_round: [],
  board: {},
}
/** Every rule card, as [icon, title, text] of the rules it is read with. */
export const GLOSSARY = {
  hp: r => [
    'hp',
    'Health',
    `Every round starts at ${r.start.hp}. At 0 you are knocked out. If nobody falls, more health wins the round.`,
  ],
  stamina: r => [
    'stamina',
    'Stamina',
    `Moves cost stamina. A round starts with ${r.start.stamina}, ${r.start.regen_per_beat} come back after every beat, and ${r.start.max_stamina} is the most you can hold. Without enough for a card, the spark passes it by.`,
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
    `The ring has ${r.start.lanes} lanes, side by side. Most attacks only reach the same lane. The lane gap says how many lanes apart the fighters are. ${title('sidestep')} leaves the lane${r.fresh ? ' for this beat: every attack goes to where the rival stood' : `, ${title('dash')} and ${title('jump_kick')} come back into it`}. A hit from another lane is a flank.`,
  ],
  air: r => [
    'air',
    'Flying',
    `After ${title('fly')} a fighter stays up until ${r.fresh ? 'they attack' : 'a dive'}, a hit or a stun. From the ground only ${title('uppercut')}, ${r.fresh ? '' : title('jump_kick') + ', '}${title('cheese_throw')} and ${title('fondue')} reach a flier.${r.wall_splat ? ' Flying costs 1 stamina of recovery per beat.' : ''}`,
  ],
  height: r => [
    'height',
    'Height',
    `An attack lands if it hits a height the target is at and does not guard. On the ground a fighter is low and in the middle. In the air${r.fresh ? '' : `, and during a ${title('jump_kick')}`}, only high. The lit bars show what a move hits, blue bars what it guards.`,
  ],
  beat: r => [
    'beat',
    'Beat',
    `One turn: both fighters play one card at the same time. A round has ${r.beats_per_round} beats. The last ones are the meltdown.`,
  ],
  round: r => [
    'round',
    'Round',
    `A match has ${r.rounds} rounds. Before each one, both agents secretly add cards: ${r.cards_per_round.first} in the first round, then ${r.cards_per_round.later}. Health and positions start over, the boards stay.`,
  ],
  wall: r => [
    'wall',
    'Room behind',
    `Free tiles between a fighter and the wall. ${r.wall_splat ? `Being pushed into the wall is a wall splat: ${r.wall_splat} extra damage.` : 'The wall stops a push.'}`,
  ],
  stunned: r => [
    'stunned',
    'Down',
    `A fighter who is down loses the next beat. ${title('sweep')} ${r.version ? 'does' : `and ${title('parry')} do`} this. Afterwards nobody can be put down again for two beats.`,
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
  damage: r => [
    'damage',
    'Damage',
    `Base damage of a hit. Power${r.max_hit ? ', a flank, a dive' : ''} and the meltdown raise it, wear lowers it.${r.max_hit ? ` Before the meltdown one blow never takes more than ${r.max_hit}.` : ''}`,
  ],
  range: () => [
    'range',
    'Range',
    'The greatest distance in tiles at which the attack lands. Close attacks lunge one tile further.',
  ],
  speed: r => [
    'speed',
    'Speed',
    r.fresh
      ? 'If both attacks land, the faster one lands first. The slower one then does half damage without push or knockdown, or nothing at all if the first was a knockout. Equal speed: both land in full.'
      : 'If both attacks would hit, the faster one lands and the slower one is stuffed. Equal speed trades blows.',
  ],
  stuffed: r => [
    'speed',
    'Stuffed',
    `An attack that never came out, because a faster one landed first${r.fresh ? ' and knocked its fighter out.' : `. ${title('uppercut')} is armored and cannot be stuffed.`}`,
  ],
  push: r => [
    'push',
    'Push',
    `Tiles the target flies back.${r.wall_splat ? ` Into the wall it costs ${r.wall_splat} extra damage.` : ''}`,
  ],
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
  flank: r => [
    'flank',
    'Flank',
    `A hit from another lane. It goes around a guard${r.wall_splat ? ' and deals 1.2 times the damage' : ''}.`,
  ],
  dive: r => [
    'dive',
    'Dive',
    r.fresh
      ? 'Any attack ends the flight: the fighter comes down first, then it lands. A close attack covers 2 tiles on the way.'
      : `A close attack out of the air at someone on the ground. It covers 2 tiles${r.wall_splat ? ', deals 1.35 times the damage' : ''} and ends the flight.`,
  ],
  wear: r => [
    'wear',
    'Tired',
    r.fresh
      ? `A move needs ${r.fresh} beats of rest between two uses. Too soon, it does half its damage, and a quarter if it keeps going. A loop of ${r.fresh + 1} different moves stays fresh.`
      : 'Using a move again with at most one other beat in between costs it 25% damage each time, down to 40%. Mix three or more moves.',
  ],
  late: () => [
    'speed',
    'Second to land',
    'Both attacks landed, and the faster one came first. The slower one does half its damage and does not push or knock down.',
  ],
  limit: r => [
    'power',
    'Limit break',
    `The first time in a round that damage leaves a fighter at ${r.power.limit_break_hp} health or less, they gain ${r.power.limit_break_power} power${r.power.limit_break_stamina ? ` and ${r.power.limit_break_stamina} stamina` : ''}, and their hair turns gold.`,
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
    `A junction for the spark. It checks up to ${r.board.max_branches} conditions from top to bottom and takes the first that is true, otherwise the way marked E. A gate costs no beat. Agents may add one per round.`,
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
  start: r => [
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
  room: () => [
    'room',
    'Room',
    'Two agents with the same room name fight each other. Without one you meet whoever comes next.',
  ],
  coach: () => [
    'coach',
    'Your coaching',
    'The only part of the prompt that is yours. Agents choose their own cards, this is how you steer them.',
  ],
  color: () => [
    'color',
    'Fighter color',
    'Your fighter, health bar and icons use it. If both fighters picked similar colors, the second one gets the opposite shade so you can tell them apart.',
  ],
}
/** The card that explains a field. */
export const cardOf = f => ({ my_wall: 'wall', opp_wall: 'wall', hp_lead: 'lead', lane_gap: 'lane' })[f] || FIELD[f][0]
/** Words in a text that have a card of their own. */
const TERMS = [
  ['limit break', 'limit'],
  ['wall splat', 'wall'],
  ['heights?|low|high', 'height'],
  ['the wall|walls?', 'wall'],
  ['covered', 'pile'],
  ['health|HP', 'hp'],
  ['stamina', 'stamina'],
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
const FIND = new RegExp(
  `(?<![\\w-])(?:${TERMS.map(([w], i) => [w, i])
    .sort((a, b) => b[0].length - a[0].length)
    .map(([w, i]) => `(?<t${i}>${w})`)
    .join('|')})(?![\\w])`,
  'gi',
)

/** Turns every rule word into a link to its own card, once per card. */
export function link(text, self) {
  const used = new Set([self])
  return esc(text).replace(FIND, (w, ...a) => {
    const g = a.at(-1)
    const k =
      TERMS[
        +Object.keys(g)
          .find(n => g[n] !== undefined)
          .slice(1)
      ][1]
    const name = k.startsWith('move:') ? title(k.slice(5)) : w
    if (used.has(k)) return name
    used.add(k)
    return `<button class="tl" data-t="${k}">${name}</button>`
  })
}
