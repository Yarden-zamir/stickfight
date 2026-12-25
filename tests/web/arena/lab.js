// The page of the frame comparison: the real arena with a remote control. The site never contains this.
import { createArena } from '../../../src/web/arena/arena.js'
import { dress } from '../../../src/web/rulebook/index.js'
import { createChecks } from './checks.js'

const id = location.pathname.split('/').at(-1)
const source = {
  async watch(_, onChange) {
    const answer = await fetch(`/matches/${id}.json`)
    onChange(await answer.json())
  },
}

dress(document)
document.getElementById('arena').hidden = false
window.__arena = createChecks(createArena(id, { source }))
