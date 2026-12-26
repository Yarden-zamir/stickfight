// One tune per arena. Notes are semitones from the root; a chord is [root, third, fifth].
const m = [0, 3, 7]
const M = [0, 4, 7]
/** A rest. */
export const R = null
export const TUNES = [
  // Cellar March
  {
    bpm: 112,
    root: 45,
    chords: [
      [0, m],
      [-4, M],
      [-2, M],
      [-5, m],
    ],
    bass: [0, R, R, 0, R, R, 7, R, 0, R, R, 0, 5, R, 7, R],
    lead: [12, R, R, 15, R, 14, R, R, 12, R, 10, R, 7, R, R, R, 12, R, R, 15, R, 17, R, R, 19, R, 17, R, 15, R, 14, R],
    drum: 'x..x..x.x..x..x.',
    voice: 'triangle',
  },
  // Neon Rooftop
  {
    bpm: 126,
    root: 42,
    chords: [
      [0, m],
      [3, M],
      [-2, M],
      [-4, M],
    ],
    bass: [0, R, 0, R, 12, R, 0, R, 0, R, 0, R, 10, R, 7, R],
    lead: [19, R, 17, R, 15, R, R, R, 14, R, 15, R, 17, R, R, R, 19, R, 22, R, 24, R, R, R, 22, R, 19, R, 17, R, R, R],
    drum: 'x...x...x...x.x.',
    voice: 'sawtooth',
  },
  // Dojo Dawn
  {
    bpm: 96,
    root: 50,
    chords: [
      [0, m],
      [-2, M],
      [-4, M],
      [-2, M],
    ],
    bass: [0, R, R, R, R, R, 0, R, R, R, 7, R, R, R, R, R],
    lead: [12, R, R, R, 13, R, 12, R, 8, R, R, R, 7, R, R, R, 5, R, 7, R, 8, R, R, R, 12, R, 8, R, 7, R, R, R],
    drum: 'x.....x.x...x...',
    voice: 'sine',
  },
  // Mouse Hole Groove
  {
    bpm: 118,
    root: 47,
    chords: [
      [0, M],
      [5, M],
      [-3, m],
      [7, M],
    ],
    bass: [0, R, R, 4, R, R, 7, R, 9, R, R, 7, R, R, 4, R],
    lead: [12, R, 14, R, 16, R, R, 19, R, R, 16, R, 14, R, 12, R, 9, R, 12, R, 14, R, R, 16, R, R, 14, R, 12, R, R, R],
    drum: 'x..x....x..x..x.',
    voice: 'triangle',
  },
  // Cheese Moon
  {
    bpm: 88,
    root: 41,
    chords: [
      [0, M],
      [2, M],
      [-3, m],
      [5, M],
    ],
    bass: [0, R, R, R, R, R, R, R, 7, R, R, R, R, R, R, R],
    lead: [19, R, R, R, 18, R, R, R, 14, R, R, R, R, R, R, R, 16, R, R, R, 12, R, R, R, 11, R, R, R, R, R, R, R],
    drum: 'x.......x.....x.',
    voice: 'sine',
  },
  // Fondue Volcano
  {
    bpm: 138,
    root: 40,
    chords: [
      [0, m],
      [1, M],
      [-2, M],
      [1, M],
    ],
    bass: [0, 0, R, 0, 0, R, 1, R, 0, 0, R, 0, 3, R, 1, R],
    lead: [12, R, 13, R, 15, R, 13, R, 12, R, R, R, 10, R, 12, R, 19, R, 18, R, 15, R, 13, R, 12, R, R, R, R, R, R, R],
    drum: 'x.x...x.x.x...x.',
    voice: 'sawtooth',
  },
]
