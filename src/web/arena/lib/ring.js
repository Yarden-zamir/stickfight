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
export const otherSide = side => (side === 'a' ? 'b' : 'a')

const MELEE = ['scrap', 'jab', 'kick', 'jump_kick', 'uppercut', 'sweep', 'grab']
export const TOUCH = ['hit', 'blocked', 'parried']
export const isMelee = event => MELEE.includes(event.move)
/** A close attack that touched the rival. */
export const reaches = event => isMelee(event) && TOUCH.includes(event.result)

/** Flight time of a throw, in beat time. */
export const THROW_TIME = 0.37
/** The fight's own clock runs at half a second per second at 1x. */
export const PACE = 0.5
export const SPEEDS = [0.25, 0.5, 1, 2]

export const GOLD = '#ffd23f'
/** The visitor asked for less motion: no shaking, no flashes, no cuts. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
