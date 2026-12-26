// The 3D fight. The engine decides everything; the arena only shows its beats.
import { createArena } from './arena.js'

/**
 * Draws a match and follows it by itself.
 * source.watch(id, onChange) brings the match, me is the seat of this visitor or null.
 */
export function arena(id, options) {
  const { show, rounds, seeking, playback, preview, tooltips } = createArena(id, options)

  /** Ends what is playing. The arena stands by for the next round, or goes to the finale. */
  function skip() {
    const { match } = show
    if (!match || show.preview) return
    if (match.status === 'done' && match.b) rounds.beginFinale()
    else seeking.standBy(match.rounds.length)
  }

  return {
    preview: preview.start,
    stopPreview: preview.stop,
    holdPreview: preview.hold,
    skip,
    /** Who explains the cards of the deck builder. Its page is part of the arena, and one thing shows all rule cards. */
    explainLaidWith: tooltips.explainLaidWith,
    onPhase: playback.onPhase,
    state: playback.state,
  }
}
