// The short questions around a fight.
import { MAX_TAUNT, isName } from '../../game/clean.js'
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

/** Who plays second on this device. Resolves with `{ name, color }` or null. `colors` is `[[title, hex]]`. */
export const askForSecond = ({ name, color }, colors, first) =>
  ask(
    `<h2>Who is the second player?</h2><p>You pass the device to each other. New cards stay hidden until both are locked.</p><p><label>Name<input name="second" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(name)}"></label></p><fieldset class="colors"><legend>Color</legend>${colors
      .filter(([, hex]) => hex !== first.color)
      .map(
        ([title, hex]) =>
          `<label style="--h:${hex}"><input type="radio" name="color" value="${hex}" aria-label="${title}" ${hex === color ? 'checked' : ''}></label>`,
      )
      .join(
        '',
      )}</fieldset><footer><button value="" type="button" data-close>Cancel</button><button value="yes" class="go">Start the fight</button></footer>`,
    dialog => ({ name: dialog.querySelector('input').value.trim(), color: dialog.querySelector(':checked').value }),
    null,
    dialog => {
      const input = dialog.querySelector('input')
      input.oninput = () => {
        const text = input.value.trim()
        const same = text.toLowerCase() === first.name.toLowerCase()
        input.setCustomValidity(
          same ? 'That is the name of the first player.' : isName(text) ? '' : 'A name has 2 to 24 letters or digits.',
        )
      }
      input.oninput()
      input.onfocus = () => input.select() // a new name replaces the suggestion
    },
  )

/** Shows a small dialog. Resolves with `answer(dialog)` after a yes, otherwise with `none`. */
function ask(html, answer, none, prepare = () => {}) {
  const dialog = document.createElement('dialog')
  dialog.className = 'question small'
  dialog.innerHTML = `<form method="dialog">${html}</form>`
  dialog.addEventListener('keydown', event => event.stopPropagation()) // the arena listens for keys too
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close())
  prepare(dialog)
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
