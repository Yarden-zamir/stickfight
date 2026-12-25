import { rules as rulesOfToday } from '../../engine/index.js'
import { art } from './art.js'
import { FIELD, createConditions } from './conditions.js'
import { GLOSSARY, cardOf, createLinker } from './glossary.js'
import { icon } from './icons.js'
import { KIND, esc, title } from './names.js'

/** What a rulebook can say differently, for matches with older rules. See arena/old/rules.js. */
const TODAY = {
  glossary: {}, // cards instead of those of today
  terms: [], // more words that have a card
  names: {}, // what the damage calculation calls things
  playedLike: {}, // moves without a card of their own
  badge: () => '', // on the header of a move card
  statsBefore: () => '',
  statsAfter: () => '',
  startNote: () => '',
}

const stat = (key, value, label) =>
  `<span class="st" data-t="${key}" aria-label="${label}">${icon(key)}<b>${value}</b></span>`

/** Three bars, one per height: lit where an attack hits, blue where a guard holds. */
function heights({ hits, guards }) {
  const at = hits || guards
  const bar = (height, i) =>
    `<rect x="1" y="${1 + i * 8}" width="18" height="6" rx="1" ${at.includes(height) ? `class="${hits ? 'on' : 'on gd'}"` : ''}/>`
  return `<span class="st" data-t="height" aria-label="${hits ? 'hits' : 'guards'} ${at.join(', ')}"><svg class="ic hts" viewBox="0 0 20 24">${['high', 'mid', 'low'].map(bar).join('')}</svg></span>`
}

/** A move as a small picture. */
function chip(move) {
  if (move === 'stunned') return `<span class="mvi" data-t="stunned">${icon('stunned')}</span>`
  if (move === 'none') return '<span class="lit">nothing</span>'
  return `<span class="mvi k-${KIND[move] || 'move'}" data-t="move:${move}" aria-label="${title(move)}">${art(move)}</span>`
}

/**
 * Explains the game on screen with the numbers of the engine, so a rule card can never disagree with a fight.
 * names(side): how to call the fighter of that side and the rival.
 */
export function createRulebook({ names }) {
  let rules, dialect, conditions, link

  /** The rules to explain a match with. */
  function use(theRules = rulesOfToday(), theDialect = {}) {
    rules = theRules
    dialect = { ...TODAY, ...theDialect, fields: { ...FIELD, ...theDialect.fields } }
    conditions = createConditions({ chip, parse: dialect.parse, fields: dialect.fields })
    link = createLinker(dialect.terms)
  }
  use()

  /** Numbers of a move as icons: damage, range, speed and so on. all: also those that need no place on a small card. */
  function stats(move, all) {
    const rule = rules.moves[move]
    if (!rule) return ''
    const { dmg, range, speed, hits, guards, push, stun, kind, step, uses, text } = rule
    const list = [dialect.statsBefore(move, rules, all)]
    const add = (...what) => list.push(stat(...what))
    if (dmg) add('damage', dmg, 'damage')
    if (move !== 'scrap' || all) {
      if (range) add('range', range > 11 ? '∞' : range, 'range')
      if (speed !== undefined) add('speed', speed, 'speed')
      if (hits || guards) list.push(heights(rule))
      if (all && push) add('push', push, 'push')
      if (stun) add('stunned', '', 'knocks down')
      if (!dmg && kind === 'guard') list.push(stat('shield', '', 'guard').replace('data-t="shield"', 'data-t="guard"'))
      if (move === 'charge') add('power', '+' + rules.power.charge, 'power')
      if (move === 'nibble') add('hp', '+' + (/heal (\d+)/.exec(text)?.[1] || ''), 'health') // the rules say it in words only
      if (move === 'fly') add('air', '', 'flying')
      if (move === 'dash') add('distance', '−' + step, 'distance')
      if (move === 'sidestep') add('lane', '±1', 'lane')
      if (uses && all) add('uses', uses + '×', 'uses')
    }
    list.push(dialect.statsAfter(move, rules))
    return `<span class="stats">${list.join('')}</span>`
  }

  const moveCard = move => ({
    art: art(move === 'stunned' ? 'kneel' : move),
    kind: KIND[move],
    title: title(move),
    html: `${stats(move, true)}<p>${link(rules.moves[move]?.text || '', 'move:' + move)}</p>`,
  })

  const lookUp = key => (dialect.glossary[key] ?? GLOSSARY[key])?.(rules)

  function startCard() {
    const [, , text] = lookUp('start')
    const damage = `${icon('damage')} <b>${rules.moves.scrap.dmg}</b> damage`
    const html = `<p>${link(text, 'start')}</p><p class="two">${damage}${dialect.startNote(rules)}</p>`
    return { ...moveCard('scrap'), title: 'START', html }
  }

  function testCard(text, side) {
    const [me, rival] = names(side)
    return {
      icon: 'gate',
      title: 'Condition',
      html: `<div class="big">${conditions.draw(text)}</div><p>True when ${link(conditions.sentence(text, [me, rival]), '')}.</p><p class="why">Filled icons are ${esc(me)}, outlined icons are ${esc(rival)}. A plus means both must be true.</p>`,
    }
  }

  /** A field of a condition, or one of the values around a fighter: the card of its rule, with the name of its owner. */
  function fieldCard(field, side) {
    if (!dialect.fields[field]) return null
    const [symbol, who] = dialect.fields[field]
    const key = cardOf(field, symbol)
    const [, name] = lookUp(key)
    const card = { ...wordCard(key), who }
    if (who && key !== 'lead') card.title = `${names(side)[who === 'me' ? 0 : 1]}: ${name.toLowerCase()}`
    return card
  }

  function wordCard(key) {
    const entry = lookUp(key)
    if (!entry) return null
    const [symbol, name, text] = entry
    return { icon: symbol, title: name, html: `<p>${link(text, key)}</p>` }
  }

  /** The card behind a data-t key. data is the dataset of the element that asked. */
  function explain(key, data, side) {
    const [kind, name] = key.split(':')
    if (kind === 'move') return name === 'stunned' ? wordCard('stunned') : moveCard(dialect.playedLike[name] ?? name)
    if (kind === 'f') return fieldCard(name, side)
    if (key === 'start') return startCard()
    return key === 'test' ? testCard(data.x, side) : wordCard(key)
  }

  return {
    use,
    stats,
    explain,
    moveCard,
    link: (...args) => link(...args),
    drawCondition: (...args) => conditions.draw(...args),
    sayCondition: (...args) => conditions.sentence(...args),
    badge: move => dialect.badge(move, rules),
    /** What the damage calculation calls something. */
    nameOf: key => dialect.names[key] ?? lookUp(key)[1],
    get rules() {
      return rules
    },
  }
}
