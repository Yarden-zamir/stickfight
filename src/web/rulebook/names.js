// What moves are called on screen, and which kind they are.
export const NAMES = {
  jab: 'JAB FLURRY',
  kick: 'ROUNDHOUSE',
  jump_kick: 'SKY KICK',
  uppercut: 'RISING UPPERCUT',
  sweep: 'LEG SWEEP',
  grab: 'CHEESE SLAM',
  cheese_throw: 'KI VOLLEY',
  fondue: 'FON-DUE-HAAA!',
  block: 'SHIELD PUSH',
  parry: 'COUNTER',
  dodge: 'VANISH',
  dash: 'DASH',
  sidestep: 'CIRCLE',
  fly: 'TAKE OFF',
  charge: 'POWER UP',
  nibble: 'MAGIC CHEESE',
  scrap: 'SCRAP',
  stunned: 'DOWN',
  idle: 'STANDS STILL',
}
export const KIND = {
  jab: 'strike',
  kick: 'strike',
  jump_kick: 'strike',
  uppercut: 'strike',
  sweep: 'strike',
  grab: 'strike',
  cheese_throw: 'ki',
  fondue: 'ki',
  block: 'guard',
  parry: 'guard',
  dodge: 'guard',
  dash: 'move',
  sidestep: 'move',
  fly: 'move',
  charge: 'power',
  nibble: 'power',
  scrap: 'start',
}
export const title = m => (NAMES[m] || m).replace(/\b(\w)(\w*)/g, (_, a, b) => a + b.toLowerCase())
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

/** Names that fit on a card on a phone. */
const SHORT = {
  jab: 'Jab',
  kick: 'Kick',
  jump_kick: 'Sky kick',
  uppercut: 'Upper',
  sweep: 'Sweep',
  grab: 'Slam',
  cheese_throw: 'Volley',
  fondue: 'Beam',
  block: 'Shield',
  parry: 'Counter',
  dodge: 'Vanish',
  dash: 'Dash',
  sidestep: 'Circle',
  fly: 'Fly',
  charge: 'Power',
  nibble: 'Cheese',
}
export const short = move => SHORT[move] || title(move)
