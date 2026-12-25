// Dragging with a mouse, a pen or a finger. A finger that moves along the hand scrolls it, one that pulls a card
// out of it drags. The browser tells the two apart by the touch-action of the element.
const FAR = 9 // pixels before a press becomes a drag
const LIFT = 46 // a finger hides what is under it, so the card floats above

/**
 * `take(target)` gives `{ what, face }` if something can be dragged from there, `over(what, element)` shows where it
 * would land, and `drop(what, element)` puts it there. `element` is null outside of everything.
 */
export function makeDraggable(root, { take, over, drop }) {
  let press = null
  let justDragged = false

  root.addEventListener('pointerdown', event => {
    justDragged = false
    if (!event.isPrimary || event.button) return
    const found = take(event.target)
    if (found)
      press = {
        ...found,
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        touch: event.pointerType === 'touch',
        ghost: null,
      }
  })

  function under(event) {
    const element = document.elementFromPoint(event.clientX, event.clientY - (press.touch ? LIFT : 0))
    return element && root.contains(element) ? element : null
  }

  function move(event) {
    if (!press || event.pointerId !== press.id) return
    if (!press.ghost) {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < FAR) return
      press.ghost = document.createElement('div')
      press.ghost.className = 'ghost'
      press.ghost.innerHTML = press.face
      document.body.append(press.ghost)
      document.body.classList.add('dragging')
    }
    event.preventDefault()
    press.ghost.style.transform = `translate(${event.clientX}px, ${event.clientY - (press.touch ? LIFT : 0)}px) translate(-50%, -50%) rotate(-3deg)`
    over(press.what, under(event))
  }

  function end(event, landed) {
    if (!press || event.pointerId !== press.id) return
    const { what, ghost } = press
    const target = ghost && landed ? under(event) : null
    press = null
    if (!ghost) return
    ghost.remove()
    document.body.classList.remove('dragging')
    over(what, null)
    justDragged = true
    if (landed) drop(what, target)
  }

  window.addEventListener('pointermove', move, { passive: false })
  window.addEventListener('pointerup', event => end(event, true))
  window.addEventListener('pointercancel', event => end(event, false))
  // The click that ends a drag is not a click on whatever lies there.
  root.addEventListener(
    'click',
    event => {
      if (!justDragged) return
      justDragged = false
      event.stopPropagation()
      event.preventDefault()
    },
    true,
  )
  return {
    get active() {
      return !!press?.ghost
    },
  }
}
