import { dress } from './rules.js'

const $ = id => document.getElementById(id)
const id = /^\/m\/([\w-]+)/.exec(location.pathname)?.[1]

dress(document)
if (id) {
  $('arena').hidden = false
  import('./match.js')
    .then(({ openMatch }) => openMatch(id))
    .catch(error => {
      console.error(error)
      $('msg').innerHTML = '<b>The arena did not load</b><span>Reload the page to try again.</span>'
    })
} else {
  $('lobby').hidden = false
  import('./lobby.js').then(({ openLobby }) => openLobby())
}
