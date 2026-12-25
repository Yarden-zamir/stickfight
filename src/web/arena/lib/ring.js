import { START_TILES, isMelee, otherSeat } from '../../../engine/index.js'

export { isMelee }

/** Metres per tile of the engine. The ring runs along x, its middle is 0. */
export const TILE = 1.6
export const tileX = tile => (tile - 6) * TILE
/** Width of a lane, and the height at which a flier hovers. */
export const LANE = 2.3
export const FLIGHT = 3.3
/** Height of the hips, which spins and flips turn around. */
export const PIVOT = 1.5
/** Half the ring. */
export const RX = TILE * 6.7
export const RZ = LANE * 1.75

export const SIDES = ['a', 'b']
export const otherSide = otherSeat
/** Where a fighter stands when a round begins. */
export const startOf = side => START_TILES[SIDES.indexOf(side)]

export const TOUCH = ['hit', 'blocked', 'parried']
/** A close attack that touched the rival. */
export const reaches = event => isMelee(event.move) && TOUCH.includes(event.result)

/** Moves that gather power, and moves that take both feet off the ground at once. */
export const POWER_UPS = new Set(['charge'])
export const HOPS = new Set(['dash', 'dodge', 'sidestep', 'fly', 'nibble'])

/** Flight time of a throw, in beat time. */
export const THROW_TIME = 0.37
/** The fight's own clock runs at half a second per second at 1x. */
export const PACE = 0.5
export const SPEEDS = [0.25, 0.5, 1, 2]

export const GOLD = '#ffd23f'
/** The visitor asked for less motion: no shaking, no flashes, no cuts. */
export const calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
