// The two short questions of the builder.
import { MAX_TAUNT } from '../../game/clean.js'
import { esc } from '../rulebook/index.js'
import { nameTag } from './readout.js'

/** Asks before a player leaves. Resolves with true if they mean it. `rival` is null while nobody has come. */
export function askToLeave(rival) {
  const [title, text, yes] = rival
    ? ['Give up this fight?', `${nameTag(rival)} gets the Big Cheese.`, 'Give up']
    : ['Leave the ring?', 'Nobody has come yet, so nothing is lost.', 'Leave']
  return ask(
    `<h2>${title}</h2><p>${text}</p><footer><button value="">Stay</button><button value="yes" class="danger">${yes}</button></footer>`,
    () => true,
    false,
  )
}

/** What the rival reads when the round starts. Resolves with the text, or with the old one if nothing was changed. */
export const askForTaunt = old =>
  ask(
    `<h2>Say something to your rival</h2><p><label>They read it when the round starts.<input maxlength="${MAX_TAUNT}" autocomplete="off" value="${esc(old)}"></label></p><footer><button value="" type="button" data-close>Cancel</button><button value="yes" class="go">Say it</button></footer>`,
    dialog => dialog.querySelector('input').value.trim(),
    old,
  )

/** Shows a small dialog. Resolves with `answer(dialog)` after a yes, otherwise with `none`. */
function ask(html, answer, none) {
  const dialog = document.createElement('dialog')
  dialog.className = 'question small'
  dialog.innerHTML = `<form method="dialog">${html}</form>`
  dialog.addEventListener('keydown', event => event.stopPropagation()) // the arena listens for keys too
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close())
  document.body.append(dialog)
  dialog.showModal()
  return new Promise(resolve =>
    dialog.addEventListener('close', () => {
      const result = dialog.returnValue === 'yes' ? answer(dialog) : none
      dialog.remove()
      resolve(result)
    }),
  )
}
