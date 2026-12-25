import { defineApps, site } from 'kitshn'
import { STORAGE } from './tools/site.mjs'

export default defineApps({
  stickfight: site({
    build: 'npm run build', // always fresh: cheese.mjs carries the address it was built for
    output: 'dist',
    card: 'f696d7e8-197a-4d27-a0d6-20db1095ac30', // a deploy from here needs to know its card
    hostname: 'stickfight.yarden-zamir.com',
    spa: true, // /m/<match> is the page
    // Without `live`, because its presence would show visitors the names of members who are signed in.
    ...STORAGE,
  }),
})
