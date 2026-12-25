import { defineApps, site } from 'kitshn'
import { RECENT_SQL } from './src/game/ledger.js'

export default defineApps({
  stickfight: site({
    build: 'npm run build', // always fresh: cheese.mjs carries the address it was built for
    output: 'dist',
    hostname: 'stickfight',
    spa: true, // /m/<match> is the page
    // `everyone` holds view, so anyone may add a move. Nobody but the owner may change or delete one.
    // Without `live`, because its presence would show visitors the names of members who are signed in.
    collections: {
      moves: {
        rules: { create: 'view', read: 'view', update: 'control', delete: 'control' },
        indexes: ['match', 'room'],
        createRateLimit: { max: 60, windowSec: 60 },
        maxCreateBodyBytes: 8192,
      },
    },
    queries: { recent: { sql: RECENT_SQL } },
  }),
})
