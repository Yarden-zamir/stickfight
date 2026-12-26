// A gate as a sentence: "If the rival is close, play Rising Uppercut. Otherwise play Sky Kick." The player taps the bold
// parts, and the plan finds the cells and joins the pipes.
import { CARDS, isGate } from '../../engine/index.js'
import { esc, moveFace } from '../rulebook/index.js'
import { planGate } from './gate-plan.js'
import { rulebook } from './panel.js'
import { askForQuestion } from './question-sheet.js'
import { PRESETS, say } from './question.js'
import { HAND, KIND, listing, title } from './words.js'

/** Two moves that go well with every common question, so that the sentence makes sense from the start. */
const GOOD = {
  'distance <= 2': ['uppercut', 'jump_kick'],
  'distance > 3': ['cheese_throw', 'kick'],
  'opp_last in block,parry,dodge': ['grab', 'kick'],
  'opp_stunned == true': ['uppercut', 'sweep'],
  'opp_air == true': ['cheese_throw', 'kick'],
  'opp_repeats >= 2': ['parry', 'kick'],
  'my_result == hit': ['uppercut', 'jab'],
  'my_hp < opp_hp': ['nibble', 'kick'],
  'visits == 0': ['charge', 'kick'],
}
const LAST = ['fondue', 'kick'] // for the last beats, whose number is a rule of the game
const goodFor = test => GOOD[test] ?? (test.startsWith('beat') ? LAST : ['uppercut', 'kick'])

/** The first pair that fits on the board: the good one, or one that uses what lies there. */
function pairFor(draft, at, test) {
  const [yes, no] = goodFor(test)
  const pairs = [
    [yes, no],
    ...CARDS.map(move => [yes, move]),
    ...CARDS.map(move => [move, no]),
    ...CARDS.flatMap(one => CARDS.map(two => [one, two])),
  ]
  let second = null // works too, but takes away a card that the player has just laid
  for (const [one, two] of pairs) {
    if (one === two) continue
    const { problem, replaces } = planGate(draft, { at, test, yes: one, no: two })
    if (problem) continue
    if (!replaces.length) return [one, two]
    second ??= [one, two]
  }
  return second ?? [yes, no]
}

/**
 * Asks for the sentence. Resolves with the cards to lay, with 'by hand' if the player wants to build the gate alone, or
 * with null. `at` is the cell that was chosen, or null.
 */
export function askForGate(draft, at) {
  const dialog = document.createElement('dialog')
  dialog.className = 'question sentence'
  dialog.setAttribute('aria-labelledby', 'gh')
  let test = PRESETS[0][1]
  let [yes, no] = pairFor(draft, at, test)
  let part = 'test'
  let own = false // the player chose the moves, so a new question leaves them alone

  const plan = (change = {}) => planGate(draft, { at, test, yes, no, ...change })
  const words = () => PRESETS.find(([, known]) => known === test)?.[2] ?? say(test)

  function where({ problem, at: cell, yes: one, no: two, replaces, covers }) {
    if (problem) return `<b class="bad">${esc(problem)}</b>`
    const each = spot => `${title(spot.move)} ${spot.lies ? 'is already' : 'goes'} on ${spot.at}`
    const names = cells =>
      listing(cells.map(at => `${isGate(draft.top(at)) ? 'the gate' : title(draft.top(at).move)} on ${at}`))
    const costs = [
      replaces.length && `<b class="bad">Takes away your new ${names(replaces)}.</b>`,
      covers.length && `Covers ${names(covers)}.`,
    ]
    return [`The gate goes on <b>${cell}</b>. ${each(one)}, ${each(two)}.`, ...costs.filter(Boolean)].join(' ')
  }

  function options() {
    if (part === 'test')
      return `<div class="chips">${PRESETS.map(([name, known], i) => `<button type="button" data-test="${i}" aria-pressed="${known === test}">${esc(name)}</button>`).join('')}<button type="button" data-other aria-pressed="${!PRESETS.some(([, known]) => known === test)}">Something else...</button></div>`
    const now = part === 'yes' ? yes : no
    return `<div class="fan on">${HAND.flatMap(({ moves }) => moves)
      .map(move => {
        const { problem } = plan({ [part]: move })
        return `<button type="button" class="tile cd k-${KIND[move]}" data-move="${move}" aria-pressed="${move === now}" ${problem ? 'aria-disabled="true"' : ''} aria-label="${title(move)}${problem ? ', does not fit' : ''}">${moveFace({ move }, { rulebook })}</button>`
      })
      .join('')}</div>`
  }

  function draw() {
    const result = plan()
    const slot = (id, text) =>
      `<button type="button" class="slot1 ${id}" data-part="${id}" aria-pressed="${part === id}">${esc(text)}</button>`
    const down = dialog.querySelector('.q-body')?.scrollTop ?? 0
    dialog.innerHTML = `<form method="dialog"><header class="q-top"><h2 id="gh">Your free gate</h2><button type="button" class="x" data-close aria-label="Close without a gate">×</button></header>
<p class="q-say">If ${slot('test', words())}, play ${slot('yes', title(yes))}. Otherwise play ${slot('no', title(no))}.</p>
<div class="q-body"><h3>${part === 'test' ? 'What should it ask?' : part === 'yes' ? 'What to do if yes?' : 'What to do if no?'}</h3>${options()}</div>
<p class="q-where" aria-live="polite">${where(result)}</p>
<footer><button type="button" data-hand>Build it by hand</button><button type="button" class="go" data-use ${result.problem ? 'disabled' : ''}>Lay it</button></footer></form>`
    dialog.querySelector('.q-body').scrollTop = down
    dialog.querySelector(`[data-part="${part}"]`).focus({ preventScroll: true })
  }

  function ask(next) {
    test = next
    if (!own || plan().problem) [yes, no] = pairFor(draft, at, test)
    draw()
  }

  dialog.addEventListener('click', async event => {
    if (event.target === dialog) return dialog.close()
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const { dataset } = button
    if ('close' in dataset) return dialog.close()
    if ('hand' in dataset) return dialog.close('hand')
    if ('use' in dataset) return dialog.close('use')
    if (dataset.part) part = dataset.part
    else if (dataset.test) return ask(PRESETS[dataset.test][1])
    else if ('other' in dataset) {
      const answer = await askForQuestion(test, 1)
      return answer === null ? undefined : ask(answer)
    } else if (dataset.move && !button.hasAttribute('aria-disabled')) {
      own = true
      if (part === 'yes') yes = dataset.move
      else no = dataset.move
    } else return
    draw()
  })
  dialog.addEventListener('keydown', event => event.stopPropagation()) // the arena listens for keys too

  document.body.append(dialog)
  draw()
  dialog.showModal()
  return new Promise(resolve =>
    dialog.addEventListener('close', () => {
      const answer = dialog.returnValue
      dialog.remove()
      resolve(answer === 'use' ? plan() : answer === 'hand' ? 'by hand' : null)
    }),
  )
}
