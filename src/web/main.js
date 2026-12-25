import { dress } from './rulebook/index.js'

const $ = id => document.getElementById(id)
// An address that leads nowhere shows the lobby, and says so in the address bar.
const id = /^\/m\/([\w-]+)/.exec(location.pathname)?.[1]

if (!id && location.pathname !== '/') history.replaceState(null, '', `/${location.search}`)

dress(document)
$(id ? 'arena' : 'lobby').hidden = false
const opened = id
  ? import('./match.js').then(({ openMatch }) => openMatch(id))
  : import('./lobby.js').then(({ openLobby }) => openLobby())
opened.catch(error => {
  console.error(error)
  $('broken').hidden = false
})
