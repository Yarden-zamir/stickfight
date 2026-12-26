// The test fight from the first beat to the last: who the player tries the board against, what they decided for the
// rival, and which beat is on screen. What it looks like is in bench.js.
import { cleanCards, isGate, otherSeat } from '../../engine/index.js'
import { benchPanel, gateNote, gateUse, puppetOf, stillText, withoutQuestion } from './bench.js'
import { guess, levelFor, spar, sparText } from './sparring.js'

const FRESH = {
  tried: null, // the last test: its rounds, the one that is shown, and what the gates did in it
  verdict: null,
  open: false, // the test is on the panel instead of the cards
  beat: 1, // the chosen one
  live: 1, // the one that the arena shows
  runs: false, // it plays on by itself
}

/**
 * `scene()` gives `{ match, me, draft }` as they are now. `onTest` is called before every new result, `onOpen` when the
 * test takes over the panel, and `draw` when something has changed. `onPreview` and `onHold` are those of the arena.
 */
export function createTrial({ el, memory, scene, onPreview, onHold, onTest, onOpen, draw }) {
  let state = { ...FRESH }
  let moves = {} // what the player decided for the rival, by beat. It stays for the next test of this round
  let guesses = {} // boards by level, for this round

  function set(change) {
    Object.assign(state, change)
    draw()
  }

  function level() {
    const { match, me } = scene()
    return levelFor(match, me, memory.read('against'))
  }

  /** Fights the board as it is now. A rival who guesses has several boards. `turn` says which one is shown, or `rival`, the board itself. */
  function test(turn = 0, rival = null) {
    const { match, me, draft } = scene()
    const now = level()
    const mine = [...match.boards[me], ...cleanCards(draft.cards, match.round)]
    const puppet = puppetOf(now, me, moves)
    const alone = now === 'still' || now === 'known'
    guesses[now] ??= alone ? [match.boards[otherSeat(me)]] : guess(match, me, now)
    const boards = guesses[now]
    const all = spar(match, me, mine, boards, puppet)
    const foe = otherSeat(me)
    // The usual result comes first, so a choice of the player may change the order. The rival stays the same one.
    const same = rival ? all.rounds.findIndex(({ decks }) => decks[foe] === rival) : -1
    const shown = same < 0 ? turn % all.rounds.length : same
    const round = all.rounds[shown]
    const use = gateUse(round, me)
    const { gate } = draft
    const others =
      gate && !alone ? withoutQuestion(mine, gate).map(board => spar(match, me, board, boards, puppet).wins) : []
    const wins = others.length ? { with: all.wins, without: Math.max(...others), of: boards.length } : null
    const note =
      gate && gateNote(gate, use.get(mine.findIndex(card => isGate(card) && card.round === match.round)), wins)
    const choices = Object.keys(moves).length
    const verdict =
      now === 'still' ? { result: '', text: stillText(round, me, moves) } : sparText(now, all, round, me, choices)
    onTest()
    Object.assign(state, {
      tried: { round, turn: shown, use, note },
      verdict,
      beat: Math.min(state.beat, round.beats.length),
    })
  }

  /** The button: shows the whole fight. Pressed again, it shows the next guess. */
  function tryIt() {
    test(state.open && state.tried ? state.tried.turn + 1 : 0)
    onOpen()
    state.open = true
    playFrom(1)
  }

  /** The test runs until it is paused. With `once` it shows one beat and holds. */
  function playFrom(beat, once = false) {
    const last = state.tried.round.beats.length
    const from = Math.max(1, Math.min(beat, last))
    set({ beat: from, live: from, runs: !once })
    onPreview(state.tried.round, { beat: from, once, onBeat: follow })
  }

  /** While it runs, only the mark moves: a new panel under the finger would swallow a tap. */
  function follow(live, holds) {
    if (!state.tried) return
    if (holds) {
      if (live !== state.beat || state.runs) set({ live, beat: live, runs: false })
      return
    }
    state.live = live
    if (!state.runs) return set({ runs: true })
    for (const beat of el.querySelectorAll('[data-beat]'))
      beat.classList.toggle('live', Number(beat.dataset.beat) === live)
    const strip = el.querySelector('.beats')
    const { offsetLeft, offsetWidth } = strip.querySelector('.live')
    const at = offsetLeft - strip.scrollLeft
    if (at < 0 || at + offsetWidth > strip.clientWidth)
      strip.scrollTo({ left: offsetLeft - offsetWidth, behavior: 'smooth' })
  }

  const current = () => (state.runs ? state.live : state.beat)
  function again() {
    const { round, turn } = state.tried
    test(turn, round.decks[otherSeat(scene().me)])
    playFrom(state.beat, !state.runs)
  }

  function end() {
    onPreview(null)
    state.verdict = null // the line says again what comes next
    set({ open: false })
  }

  return {
    get open() {
      return state.open
    },
    get tried() {
      return state.tried
    },
    get verdict() {
      return state.verdict
    },
    level,
    end,
    /** Another round: nothing of the last one counts any more. */
    reset() {
      state = { ...FRESH }
      moves = {}
      guesses = {}
    },
    /** The cards have changed, so the result is out of date. */
    drop() {
      if (state.tried) onPreview(null)
      Object.assign(state, { tried: null, verdict: null, open: false })
    },
    /** `rival` is HTML. */
    panel(rival) {
      const { tried, beat, live, runs } = state
      const { round, note } = tried
      return benchPanel({ round, me: scene().me, level: level(), moves, beat, live, runs, note, rival })
    },
    commands: {
      try: tryIt,
      endTest: end,
      against(wish) {
        memory.write('against', wish)
        if (state.tried) onPreview(null)
        Object.assign(state, { tried: null, verdict: null })
        if (scene().draft.board.length) tryIt()
        else draw()
      },
      beat: beat => playFrom(beat, !state.runs),
      step: () => playFrom(current() + 1, true),
      stepBack: () => playFrom(current() - 1, true),
      play() {
        const runs = !state.runs
        set({ runs, ...(!runs && { beat: state.live }) })
        onHold(!runs)
      },
      /** The player decides what the rival does on this beat. Without a move the rival is left alone again. */
      foe(move) {
        const { [state.beat]: _, ...others } = moves
        moves = move ? { ...others, [state.beat]: move } : others
        again()
      },
      forget() {
        moves = {}
        again()
      },
    },
  }
}
