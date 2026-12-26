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
import { createOldLook } from './old/look.js'
import { createPlayback } from './playback.js'
import { createPreview } from './preview.js'
import { createRounds } from './rounds.js'
import { createBoards } from './screen/boards.js'
import { createCards } from './screen/cards.js'
import { createHud } from './screen/hud.js'
import { createLabels } from './screen/labels.js'
import { createLog } from './screen/log.js'
import { createPops } from './screen/pops.js'
import { createSigns } from './screen/signs.js'
import { createSparkRun } from './screen/spark-run.js'
import { createTalk } from './screen/talk.js'
import { createTexts } from './screen/texts.js'
import { createTooltips } from './screen/tooltips.js'
import { createTrack } from './screen/track.js'
import { createSeeking } from './seeking.js'
import { createSound } from './sound/index.js'
import { createCamera } from './stage/camera.js'
import { createPicture } from './stage/picture.js'
import { createStage } from './stage/stage.js'
import { createSurroundings } from './stage/surroundings.js'
import { createState } from './state.js'

/** Builds all parts of the arena and lets them run. index.js is the door for the page. */
export function createArena(id, { source, me = null }) {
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
  add('old', createOldLook)
  add('moods', createMoods)
  add('texts', createTexts)
  add('boards', createBoards)
  add('sparkRun', createSparkRun)
  add('tooltips', createTooltips)
  add('log', createLog)
  add('pops', createPops)
  add('talk', createTalk)
  add('track', createTrack)
  add('signs', createSigns)
  add('labels', createLabels)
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

  const { stage, picture, follow, playback, preview } = parts
  playback.eachFrame(preview.watch)
  stage.setScene(0)
  picture.resize()
  follow.start()
  playback.start()

  return parts
}
