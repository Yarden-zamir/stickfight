// The 3D fight. The engine decides everything; the arena only shows its beats.
import { createChecks } from './checks.js'
import { createControls } from './controls/controls.js'
import { createPhone } from './controls/phone.js'
import { createDebris } from './effects/debris.js'
import { createEffects } from './effects/effects.js'
import { createFlashes } from './effects/flashes.js'
import { createProps } from './effects/props.js'
import { createSparks } from './effects/sparks.js'
import { createAftermath } from './fight/aftermath.js'
import { createContacts } from './fight/contacts.js'
import { createFinale } from './fight/finale.js'
import { createImpact } from './fight/impact.js'
import { createKi } from './fight/ki.js'
import { createMoods } from './fight/mood.js'
import { createWords } from './fight/words.js'
import { createBodies } from './fighters/body.js'
import { createChoreography } from './fighters/choreography.js'
import { createFalls } from './fighters/falls.js'
import { createGear } from './fighters/gear.js'
import { createMovement } from './fighters/movement.js'
import { createPaths } from './fighters/paths.js'
import { createTravel } from './fighters/travel.js'
import { createFollow } from './follow.js'
import { $ } from './lib/dom.js'
import { createPlayback } from './playback.js'
import { createPreview } from './preview.js'
import { createRounds } from './rounds.js'
import { createBoards } from './screen/boards.js'
import { createCards } from './screen/cards.js'
import { createHud } from './screen/hud.js'
import { createLog } from './screen/log.js'
import { createPops } from './screen/pops.js'
import { createSparkRun } from './screen/spark-run.js'
import { createTalk } from './screen/talk.js'
import { createTexts } from './screen/texts.js'
import { createTooltips } from './screen/tooltips.js'
import { createTrack } from './screen/track.js'
import { createSeeking } from './seeking.js'
import { createSound } from './sound.js'
import { createCamera } from './stage/camera.js'
import { createPicture } from './stage/picture.js'
import { createStage } from './stage/stage.js'
import { createSurroundings } from './stage/surroundings.js'
import { createState } from './state.js'

/**
 * Draws a match and follows it by itself.
 * source.watch(id, onChange) brings the match, me is the seat of this visitor or null.
 */
export function arena(id, { source, me = null }) {
  // Every part gets all parts before it and says in its first line which of them it uses. So the order below matters.
  const parts = { id, source, me, stageEl: $('stage'), canvas: $('cv'), sound: createSound(), ...createState() }
  const add = (name, create) => (parts[name] = create(parts))

  add('stage', createStage)
  add('sparkles', createSparks)
  add('flashes', createFlashes)
  add('rubble', createDebris)
  add('props', createProps)
  add('effects', createEffects)
  add('ki', createKi)
  add('bodies', createBodies)
  add('picture', createPicture)

  add('cards', createCards)
  add('moods', createMoods)
  add('texts', createTexts)
  add('boards', createBoards)
  add('sparkRun', createSparkRun)
  add('tooltips', createTooltips)
  add('log', createLog)
  add('pops', createPops)
  add('talk', createTalk)
  add('track', createTrack)
  add('hud', createHud)

  add('director', createCamera)
  add('paths', createPaths)
  add('travels', createTravel)
  add('falls', createFalls)
  add('choreography', createChoreography)
  add('gear', createGear)
  add('movement', createMovement)
  add('finale', createFinale)
  add('impact', createImpact)
  add('words', createWords)
  add('contacts', createContacts)
  add('aftermath', createAftermath)
  add('surroundings', createSurroundings)

  add('rounds', createRounds)
  add('playback', createPlayback)
  add('seeking', createSeeking)
  add('controls', createControls)
  add('phone', createPhone)
  add('follow', createFollow)
  add('preview', createPreview)
  createChecks(parts)

  const { stage, picture, follow, playback, preview } = parts
  stage.setScene(0)
  picture.resize()
  follow.start()
  playback.start()

  /** Ends what is playing. The arena stands by for the next round, or goes to the finale. */
  function skip() {
    const { match } = parts.show
    if (!match || parts.show.preview) return
    if (match.status === 'done' && match.b) parts.rounds.beginFinale()
    else parts.seeking.standBy(match.rounds.length)
  }

  return {
    preview: preview.start,
    stopPreview: preview.stop,
    skip,
    onPhase: playback.onPhase,
    state: playback.state,
  }
}
