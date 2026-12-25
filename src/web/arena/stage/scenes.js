// The six arenas, one per round. Each one has its own floor, its own kind of seats and one big thing to remember it by.
// Now and then something passes by: one event at a time, high up or far behind the fight, with a quiet pause after each.
// Rules that keep them readable: large plain shapes, few colours, nothing small behind the fighters, and detail only far away or up high.
import { cellar } from './maps/cellar.js'
import { dojo } from './maps/dojo.js'
import { moon } from './maps/moon.js'
import { mouseHole } from './maps/mouse-hole.js'
import { rooftop } from './maps/rooftop.js'
import { volcano } from './maps/volcano.js'

export const SCENES = [cellar, rooftop, dojo, mouseHole, moon, volcano]
