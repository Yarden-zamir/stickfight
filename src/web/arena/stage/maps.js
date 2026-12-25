import { canvas, createKit } from './maps/kit.js'
import { SCENES } from './scenes.js'
import * as THREE from '../vendor/three.js'

export function createMaps({ scene, groundMat }) {
  const made = []

  /** Builds an arena once: its group, seats, moving parts and the pattern of the ring. */
  function get(index) {
    if (made[index]) return made[index]
    const { build, ring } = SCENES[index]
    const g = new THREE.Group()
    const alive = []
    const built = build(createKit(g, alive, groundMat))
    scene.add(g)
    made[index] = { ...built, g, alive, durations: alive.durations, ring: canvas(1280, 480, ring) }
    return made[index]
  }

  return { get, all: made }
}
