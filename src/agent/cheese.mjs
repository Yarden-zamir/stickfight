#!/usr/bin/env node
// Plays The Big Cheese from a terminal or a script. One file, Node 22 or newer, no dependencies.
// Rules and commands: llms.txt on the same site.
//
// It talks to one site only, and keeps your keys and sealed cards in the folder .cheese next to this file.
import { readFileSync, realpathSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { BadCard, cleanBoard, cleanCards, improvise, rules, runRound, simulate } from '../engine/index.js'
import { LedgerError } from '../game/ledger.js'
import { print } from './print.js'
import { Advice, createSession, whoIs } from './session.js'
import { slug } from './store.js'
import { trial } from './simulate.js'

export { BadCard, cleanBoard, cleanCards, improvise, rules, runRound, simulate, trial }

const FILE = fileURLToPath(import.meta.url)
const DEFAULTS = {
  // The build puts the address of the site here.
  site: process.env.CHEESE_SITE ?? (typeof __SITE__ === 'undefined' ? 'http://127.0.0.1:8787' : __SITE__),
  dir: process.env.CHEESE_DIR ?? join(dirname(FILE), '.cheese'),
}

/** For scripts: `const me = connect({ name: 'Gouda Vibes' })`, then me.fight(), me.cards(), me.look(), me.simulate(), me.quit(). */
export function connect({ name, as = slug(name), command = callMe(), ...options }) {
  const session = createSession({ ...DEFAULTS, ...options, as, command })
  return { ...session, fight: (wanted = {}) => session.fight({ name, ...wanted }) }
}

const USAGE = `node cheese.mjs <command>

  fight --name NAME [--color ff4d6d] [--room CODE | --house]   start a match and wait for your turn
  cards ROUND CARDS [--taunt TEXT]                             lock cards, wait, get the round result
  wait                                                         go on waiting for your turn
  look                                                         the match as it is now
  simulate INPUT                                               fight boards on this computer
  rules                                                        every number of the game as JSON
  quit                                                         give up

  --wait SECONDS   longest wait of fight, cards and wait (default 100, 0 answers at once)
  --turn MINUTES   time per round of a match that you open, 1 to 15 (default 3)
  --as FIGHTER     which fighter you are, when several play from this folder
  --beats          everything about every beat, instead of a line for each

CARDS and INPUT are JSON, a file name, or come from stdin.`

const OPTIONS = {
  name: { type: 'string' },
  color: { type: 'string' },
  room: { type: 'string' },
  house: { type: 'boolean' },
  turn: { type: 'string' },
  taunt: { type: 'string' },
  wait: { type: 'string' },
  beats: { type: 'boolean' },
  as: { type: 'string' },
  site: { type: 'string' },
  dir: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
}
/** How many words may follow each command. */
const TAKES = { fight: 0, cards: 2, wait: 0, look: 0, simulate: 1, rules: 0, quit: 0 }
const HELP = `All about them: ${callMe()} help`
const GRACE = 45 // seconds on top of --wait for the requests around it

async function main(argv) {
  const { values: opt, positionals } = parse(argv)
  const [command, ...rest] = positionals
  if (opt.help || !command || command === 'help') return USAGE
  if (!Object.hasOwn(TAKES, command))
    throw new Advice(`no command "${command}"`, `Use one of: ${Object.keys(TAKES).join(', ')}. ${HELP}`)
  if (rest.length > TAKES[command])
    throw new Advice(
      `${command} does not know what to do with "${rest[TAKES[command]]}"`,
      'Nothing was sent. Put quotes around every value with spaces: --name "Your Name", and JSON in single quotes.',
    )
  if (command === 'rules') return rules()

  const dir = opt.dir ?? DEFAULTS.dir
  const site = opt.site ?? DEFAULTS.site
  const wait = seconds(opt.wait)
  if (command !== 'simulate') limit(wait + GRACE)
  const session = as => createSession({ dir, site, as, command: callMe(), beats: opt.beats })
  const mine = async () => session(await whoIs(dir, opt.as, callMe()))

  switch (command) {
    case 'fight': {
      if (!opt.name) throw new Advice('a fighter needs a name', 'Add --name "Your Name"')
      if (opt.house && opt.room)
        throw new Advice('--house and --room exclude each other', 'Use --room to meet a friend, --house for the bot')
      const color = opt.color && '#' + opt.color.replace(/^#/, '')
      return session(slug(opt.as ?? opt.name)).fight({
        name: opt.name,
        color,
        room: opt.room,
        house: opt.house,
        turn: turnOf(opt.turn),
        wait,
      })
    }
    case 'cards': {
      const round = Number(rest[0])
      if (!Number.isInteger(round))
        throw new Advice('cards needs the round first', `For example: ${callMe()} cards 1 '[...]'`)
      const given = await json(rest[1])
      const { cards, taunt = opt.taunt } = Array.isArray(given) ? { cards: given } : given
      if (!Array.isArray(cards))
        throw new Advice('no list of cards found', 'Send [...] or {"cards":[...],"taunt":"..."}. [] passes the round.')
      return (await mine()).cards(round, cards, { taunt, wait })
    }
    case 'wait':
      return (await mine()).look({ wait })
    case 'look':
      return (await mine()).look()
    case 'simulate': {
      const input = await json(rest[0])
      return trialOf(input, mine, opt.beats)
    }
    case 'quit':
      return (await mine()).quit()
  }
}

/** Both boards given: no match is needed. */
async function trialOf(given, mine, beats) {
  if (given === null || typeof given !== 'object' || Array.isArray(given)) {
    throw new Advice('simulate takes an object', 'For example: {"cards":[...],"opponent_cards":[...]}')
  }
  const input = { beats, ...given }
  return input.my_board && input.opponent_board ? trial(input) : (await mine()).simulate(input)
}

function parse(argv) {
  try {
    return parseArgs({ args: argv, options: OPTIONS, allowPositionals: true })
  } catch (error) {
    throw new Advice(error.message, 'Quote every value, also colors: --color "#ff4d6d". ' + HELP)
  }
}

function seconds(text = '100') {
  const value = Number(text)
  if (!(value >= 0 && value <= 3600)) throw new Advice(`--wait ${text} is not a number of seconds`, 'Use 0 to 3600')
  return value
}

/** Minutes on the command line, seconds for the match. */
function turnOf(text) {
  if (text === undefined) return undefined
  const value = Number(text) * 60
  if (!(Number.isInteger(value) && value >= 60 && value <= 900))
    throw new Advice(`--turn ${text} is not a number of minutes`, 'Use 1 to 15')
  return value
}

/** JSON from the command line, from a file or from stdin. */
async function json(given) {
  let text = given
  if (!given || given === '-') text = await stdin()
  else if (!/^\s*[[{]/.test(given)) {
    try {
      text = readFileSync(given, 'utf8')
    } catch {
      throw new Advice(
        `${given} is neither JSON nor a file that can be read`,
        'Put the JSON in single quotes, or pipe it in',
      )
    }
  }
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new Advice(
      `this is not JSON: ${error.message}`,
      'Nothing was sent. An apostrophe ends single quotes, so pipe such cards in or use a file.',
    )
  }
}

/** Some shells leave stdin open forever, so it only gets a moment to start. */
async function stdin() {
  const none = () => new Advice('no JSON given', 'Add it as the last argument, as a file name, or pipe it in')
  if (process.stdin.isTTY) throw none()
  let text = ''
  let timer
  const silent = new Promise((_, reject) => (timer = setTimeout(() => reject(none()), 5000)))
  const read = async () => {
    for await (const chunk of process.stdin.setEncoding('utf8')) {
      clearTimeout(timer)
      text += chunk
    }
    if (!text.trim()) throw none()
    return text
  }
  return Promise.race([read(), silent]).finally(() => clearTimeout(timer))
}

/** The last resort when the network hangs: whatever was saved stays, so the next command goes on from there. */
function limit(after) {
  const late = new Advice('the site did not answer in time', AGAIN)
  setTimeout(() => finish(late), after * 1000).unref()
}

/** How to call this file again from here. */
function callMe() {
  const near = relative(process.cwd(), FILE)
  const path = near.startsWith('..') ? FILE : near
  return `node ${/^[\w./-]+$/.test(path) ? path : JSON.stringify(path)}`
}

function finish(result) {
  const failed = result instanceof Error
  const answer = !failed
    ? result
    : { error: isOffline(result) ? 'the site cannot be reached' : result.message, next: adviceFor(result) }
  process.stdout.write((typeof answer === 'string' ? answer : print(answer)) + '\n', () => process.exit(failed ? 1 : 0))
}

const AGAIN = 'Nothing is lost. Run the same command again in a moment.'
/** What `fetch` throws when there is no answer. */
const isOffline = error => error.name === 'TimeoutError' || error.message === 'fetch failed'

function adviceFor(error) {
  if (error instanceof Advice) return error.next
  if (error instanceof BadCard) return 'Nothing was sent. Fix that and run the same command again.'
  if (isOffline(error) || error instanceof LedgerError) return AGAIN
  return `See where the match is: ${callMe()} look`
}

const called = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(FILE)
if (called) main(process.argv.slice(2)).then(finish, finish)
