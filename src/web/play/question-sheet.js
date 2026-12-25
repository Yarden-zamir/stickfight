// The sheet where a player chooses what a gate asks: common questions first, every field of the rules below them.
import { MAX_TEST_LENGTH, cleanCards } from '../../engine/index.js'
import { esc } from '../rulebook/index.js'
import {
  COMPARE,
  FIELDS,
  MAX_TESTS,
  PRESETS,
  RESULTS,
  isNumber,
  read,
  say,
  sentence,
  shown,
  start,
  valueWord,
  write,
} from './question.js'
import { RULES, named } from './words.js'

const LAST = [...RULES.cards, 'scrap', 'stunned', 'none']
const groups = [...new Set(Object.values(FIELDS).map(field => field.group))]
const options = (list, now) =>
  list
    .map(([value, text]) => `<option value="${esc(value)}" ${value === now ? 'selected' : ''}>${esc(text)}</option>`)
    .join('')

function fieldSelect(now, i) {
  return `<select data-field="${i}" aria-label="What to look at">${groups
    .map(
      group =>
        `<optgroup label="${group}">${options(
          Object.entries(FIELDS)
            .filter(([, meta]) => meta.group === group)
            .map(([field, meta]) => [field, meta.name]),
          now,
        )}</optgroup>`,
    )
    .join('')}</select>`
}

function numberControls({ field, op, values }, i) {
  const meta = FIELDS[field]
  const compared = isNumber(values[0])
  const others = Object.entries(FIELDS).filter(([other, { type }]) => type === 'number' && other !== field)
  const [value] = values
  const control =
    op === 'in'
      ? `<label class="list"><span>Numbers, with commas between them</span><input data-list="${i}" inputmode="numeric" autocomplete="off" value="${esc(values.join(', '))}"></label>`
      : compared
        ? `<select data-other="${i}" aria-label="Compare with">${options(
            others.map(([other, { name }]) => [other, name]),
            value,
          )}</select>`
        : `<span class="stepper"><button type="button" data-step="${i}" data-by="-1" aria-label="Less">−</button><output aria-live="polite">${esc(shown(field, value))}${meta.unit ? ` ${meta.unit}${Number(value) === 1 ? '' : 's'}` : ''}</output><button type="button" data-step="${i}" data-by="1" aria-label="More">+</button></span>`
  const kind =
    op === 'in'
      ? ''
      : `<button type="button" class="plain" data-kind="${i}">${compared ? 'Compare with a number' : 'Compare with something else'}</button>`
  return `<select data-op="${i}" aria-label="How to compare">${options(Object.entries(COMPARE), op)}</select>${control}${kind}`
}

function choiceControls({ field, op, values }, i) {
  const all = FIELDS[field].type === 'move' ? LAST : Object.keys(RESULTS)
  const not = op === '!='
  return `<select data-not="${i}" aria-label="Is or is not">${options(
    [
      ['is', 'is one of'],
      ['not', 'is not'],
    ],
    not ? 'not' : 'is',
  )}</select><div class="chips" role="group" aria-label="Choices">${all.map(value => `<button type="button" data-choice="${i}" data-value="${value}" aria-pressed="${values.includes(value)}">${esc(valueWord(field, value))}</button>`).join('')}</div>`
}

function flagControls({ field, op, values }, i) {
  const { yes, no } = FIELDS[field]
  const now = (op !== '!=') === (values[0] === 'true')
  return `<div class="chips" role="group" aria-label="Yes or no">${[
    [true, yes],
    [false, no],
  ]
    .map(
      ([value, text]) =>
        `<button type="button" data-flag="${i}" data-value="${value}" aria-pressed="${now === value}">${sentence(text)}</button>`,
    )
    .join('')}</div>`
}

const controls = (test, i) =>
  ({ number: numberControls, move: choiceControls, result: choiceControls, flag: flagControls })[
    FIELDS[test.field].type
  ](test, i)

/** Opens the sheet. Resolves with the new question, or null if the player leaves it as it was. */
export function askForQuestion(text, number) {
  const dialog = document.createElement('dialog')
  dialog.className = 'question'
  dialog.setAttribute('aria-labelledby', 'qh')
  let now = read(text)

  function problem() {
    try {
      cleanCards([{ at: 'A2', if: [{ test: write(now), go: 'up' }], else: 'down' }], 1)
      return ''
    } catch (error) {
      if (write(now).length > MAX_TEST_LENGTH)
        return 'That is too long for one question. Choose fewer moves, or ask it in two.'
      return named(error.message.replace(/^card 1( \(\w+\))?: /, '')).replace(/^\w+ compares/, 'This compares')
    }
  }

  function draw() {
    const written = write(now)
    const wrong = problem()
    const focus = dialog.contains(document.activeElement) ? describe(document.activeElement) : null
    const body = dialog.querySelector('.q-body')?.scrollTop
    dialog.innerHTML = `<form method="dialog"><header class="q-top"><h2 id="qh">Question ${number}</h2><button type="button" class="x" data-close aria-label="Close without a change">×</button></header>
<p class="q-say" aria-live="polite">${wrong ? `<b class="bad">${esc(wrong)}</b>` : `Yes if <b>${esc(say(written))}</b>.`}</p>
<div class="q-body"><h3>Common questions</h3><div class="chips">${PRESETS.map(([name, test], i) => `<button type="button" data-preset="${i}" aria-pressed="${test === written}">${esc(name)}</button>`).join('')}</div>
<h3>Or build your own</h3>
${now.tests
  .map(
    (test, i) =>
      `${
        i
          ? `<div class="join"><select data-join="${i - 1}" aria-label="How the two belong together">${options(
              [
                ['and', 'and also'],
                ['or', 'or instead'],
              ],
              now.joins[i - 1],
            )}</select></div>`
          : ''
      }<div class="test" role="group" aria-label="Part ${i + 1}">${fieldSelect(test.field, i)}${controls(test, i)}${now.tests.length > 1 ? `<button type="button" class="plain" data-remove="${i}">Remove this part</button>` : ''}</div>`,
  )
  .join('')}
${now.tests.length < MAX_TESTS ? '<button type="button" data-add>Add a part</button>' : ''}
${new Set(now.joins).size > 1 ? '<p class="quiet">Parts joined with “and also” are read first, then “or instead”.</p>' : ''}</div>
<footer><button type="button" class="go" data-use ${wrong ? 'disabled' : ''}>Ask this</button></footer></form>`
    if (body) dialog.querySelector('.q-body').scrollTop = body
    if (focus) dialog.querySelector(focus)?.focus()
  }

  const describe = element => {
    const [name, value] = Object.entries(element.dataset)[0] || []
    if (!name) return null
    const second =
      element.dataset.value !== undefined
        ? `[data-value="${element.dataset.value}"]`
        : element.dataset.by !== undefined
          ? `[data-by="${element.dataset.by}"]`
          : ''
    return `[data-${name}="${value}"]${second}`
  }

  const change = (i, patch) => {
    now.tests[i] = { ...now.tests[i], ...patch }
    draw()
  }

  function clamp(field, value) {
    const { min, max } = FIELDS[field]
    return String(Math.max(min, Math.min(max, value)))
  }

  const actions = {
    preset: i => {
      now = read(PRESETS[i][1])
      draw()
    },
    add: () => {
      now.tests.push(start(now.tests.some(test => test.field === 'distance') ? 'opp_last' : 'distance'))
      now.joins.push('and')
      draw()
    },
    remove: i => {
      now.tests.splice(i, 1)
      now.joins.splice(Math.max(0, i - 1), 1)
      draw()
    },
    step: (i, { by }) => {
      const { field, values } = now.tests[i]
      const pace = /_hp$|hp_lead/.test(field) ? 5 : 1
      change(i, { values: [clamp(field, Number(values[0]) + by * pace)] })
    },
    kind: i => {
      const { field, values } = now.tests[i]
      const twin = field.startsWith('my_') ? field.replace('my_', 'opp_') : field.replace('opp_', 'my_')
      change(i, {
        values: [
          isNumber(values[0])
            ? String(FIELDS[field].start)
            : isNumber(twin) && twin !== field
              ? twin
              : field === 'distance'
                ? 'my_wall'
                : 'distance',
        ],
      })
    },
    choice: (i, { value }) => {
      const { op, values } = now.tests[i]
      if (op === '!=') return change(i, { values: [value] })
      const next = values.includes(value) ? values.filter(each => each !== value) : [...values, value]
      if (next.length) change(i, { op: next.length > 1 ? 'in' : '==', values: next })
    },
    flag: (i, { value }) => change(i, { op: '==', values: [value] }),
  }

  dialog.addEventListener('click', event => {
    if (event.target === dialog) return dialog.close()
    const button = event.target.closest('button')
    if (!button) return
    if ('close' in button.dataset) return dialog.close()
    if ('use' in button.dataset) return dialog.close('use')
    const name = Object.keys(actions).find(each => each in button.dataset)
    if (name) actions[name](Number(button.dataset[name]), button.dataset)
  })
  dialog.addEventListener('change', event => {
    const { dataset, value } = event.target
    if ('field' in dataset) change(dataset.field, start(value))
    else if ('op' in dataset) {
      const { field, values } = now.tests[dataset.op]
      const plain =
        value === 'in' && isNumber(values[0])
          ? [String(FIELDS[field].start)]
          : value === 'in'
            ? values
            : values.slice(0, 1)
      change(dataset.op, { op: value, values: plain })
    } else if ('other' in dataset) change(dataset.other, { values: [value] })
    else if ('not' in dataset) {
      const { values } = now.tests[dataset.not]
      change(
        dataset.not,
        value === 'not' ? { op: '!=', values: values.slice(0, 1) } : { op: '==', values: values.slice(0, 1) },
      )
    } else if ('join' in dataset) {
      now.joins[dataset.join] = value
      draw()
    } else if ('list' in dataset) change(dataset.list, { values: value.split(/[\s,]+/).filter(Boolean) })
  })
  dialog.addEventListener('keydown', event => {
    event.stopPropagation() // the arena listens for keys too
    if (event.key !== 'Enter' || event.target.tagName !== 'INPUT') return
    event.preventDefault()
    event.target.dispatchEvent(new Event('change', { bubbles: true }))
  })

  draw()
  document.body.append(dialog)
  dialog.showModal()
  dialog.querySelector('[aria-pressed="true"], [data-preset]').focus()
  return new Promise(resolve =>
    dialog.addEventListener('close', () => {
      const answer = dialog.returnValue === 'use' ? write(now) : null
      dialog.remove()
      resolve(answer)
    }),
  )
}
