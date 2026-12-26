import { OLDER_SQL, RECENT_SQL } from '../src/game/ledger.js'

/** Where the game lives. `SITE=http://127.0.0.1:8787` in the environment points a build or the archive elsewhere. */
export const SITE = process.env.SITE ?? 'https://stickfight.yarden-zamir.com'

/** What the site stores, for the recipe and for the test that runs a real site. */
export const STORAGE = {
  // `everyone` holds view, so anyone may add a move. Nobody but the owner may change or delete one.
  collections: {
    moves: {
      rules: { create: 'view', read: 'view', update: 'control', delete: 'control' },
      indexes: ['match', 'room'],
      createRateLimit: { max: 60, windowSec: 60 },
      maxCreateBodyBytes: 8192,
    },
  },
  queries: { recent: { sql: RECENT_SQL }, older: { sql: OLDER_SQL, params: ['before'] } },
}
