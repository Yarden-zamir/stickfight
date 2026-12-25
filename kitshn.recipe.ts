import { defineApps, site } from 'kitshn'
import { STORAGE } from './tools/site.mjs'

export default defineApps({
  stickfight: site({
    build: 'npm run build', // always fresh: cheese.mjs carries the address it was built for
    output: 'dist',
    hostname: 'stickfight',
    spa: true, // /m/<match> is the page
    // Without `live`, because its presence would show visitors the names of members who are signed in.
    ...STORAGE,
  }),
})
