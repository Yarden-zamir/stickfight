// The texts for agents. Their tables come from the engine, so they can never disagree with a fight.
import { MAX_NAME_LENGTH } from '../engine/index.js'
import { MAX_TAUNT } from '../game/clean.js'

/** What /prompt.txt says for everybody who opens it. The lobby fills the same gaps from its form. */
export const PROMPT = {
  NAME: 'pick a cheesy one',
  COLOR: 'any hex color you like',
  ROOM: 'Join the public queue. If nobody shows up within 5 minutes, fight the house bot instead.',
  COACHING: '(write your own strategy here, up to 280 characters)',
}

/** Fills every {{GAP}}. A gap without a value is a mistake in the text, not something to publish. */
export function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, gap) => {
    if (!Object.hasOwn(values, gap)) throw Error(`nothing to put into {{${gap}}}`)
    return values[gap]
  })
}

export const promptText = (template, site) => fill(template, { BASE: site, ...PROMPT })

export function llmsText(template, site, rules) {
  const moves = Object.entries(rules.moves)
  return fill(template, {
    BASE: site,
    MOVES: moves.map(moveLine).join('\n'),
    FIELDS: Object.entries(rules.fields)
      .map(([name, text]) => `- \`${name}\`: ${text}`)
      .join('\n'),
    TAUNT: MAX_TAUNT,
    CARD_NAME: MAX_NAME_LENGTH,
    FRESH: rules.fresh,
    LOOP: rules.fresh + 1,
  })
}

function moveLine([name, m]) {
  const stats = [
    m.auto && 'START only',
    m.dmg !== undefined && `${m.dmg} dmg, range ${m.range}, speed ${m.speed}`,
    m.push && `push ${m.push}`,
    m.hits && `hits ${m.hits.join(' and ')}`,
    m.guards && `guards ${m.guards.join(', ')}`,
  ].filter(Boolean)
  return `- \`${name}\`${stats.length ? ` (${stats.join(', ')})` : ''}: ${m.text}`
}
