import { defineApps, site } from 'kitshn'
import { CARD, STORAGE } from './tools/site.mjs'

export default defineApps({
  stickfight: site({
    build: 'npm run build', // always fresh: cheese.mjs carries the address it was built for
    output: 'dist',
    card: CARD, // a deploy from here needs to know its card
    hostname: 'stickfight.yarden-zamir.com',
    spa: true, // /m/<match> is the page
    // Without `live`, because its presence would show visitors the names of members who are signed in.
    ...STORAGE,
  }),
})
