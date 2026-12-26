import { BEATS, isMeltdown, isOvertime } from '../../../engine/index.js'
import { icon } from '../../rulebook/index.js'
import { $, keep, message, phone } from '../lib/dom.js'
import { SPEEDS } from '../lib/ring.js'

/** For the music: 1 to 4 for the beats of the meltdown, 5 for overtime. */
const heatLevel = beat => (isOvertime(beat) ? 5 : isMeltdown(beat) ? beat - BEATS + 4 : 0)

export function createControls({ stageEl, sound, show, rounds, seeking, tooltips }) {
  const { goTo } = seeking
  const { beginFinale, beginRound } = rounds

  // Text, cards and bars run on the browser's clock. A pause stops exactly those that are running, and play lets the same ones go on.
  let frozen = []

  const freezeAnimations = v => {
    if (v) {
      const now = stageEl
        .getAnimations({ subtree: true })
        .filter(x => x.playState === 'running' && x.effect.target.id !== 'blink')
      now.forEach(x => x.pause())
      frozen.push(...now)
    } else {
      frozen.forEach(x => x.playState === 'paused' && x.play())
      frozen = []
    }
  }

  const pause = v => {
    freezeAnimations(v)
    show.paused = v
    $('player').classList.toggle('paused', v)
    $('pp').setAttribute('aria-label', v ? 'Play' : 'Pause')
    $('pp').innerHTML = icon(v ? 'play' : 'pause')
    $('pp').dataset.x = v ? 'Play' : 'Pause'
    if (v) {
      sound.aura(0)
      sound.crowd(0)
      sound.music(0)
    } else if (show.phase !== 'wait' && show.phase !== 'end') {
      sound.music(show.roundIndex + 1)
      countHeat()
    }
  }

  const countHeat = () => {
    const h = show.heat()
    if (h > 1) sound.heat(heatLevel(show.beatIndex + 1))
  }

  const setSpeed = v => {
    show.speed = v
    keep('pace', v)
    $('spd')
      .querySelectorAll('button')
      .forEach(b => {
        const on = +b.dataset.v === v
        b.classList.toggle('on', on)
        b.setAttribute('aria-pressed', on)
      })
  }

  const setTurns = v => {
    show.turnByTurn = v
    show.skipHold = false
    keep('turns', v ? 1 : 0)
    $('tbt').classList.toggle('on', v)
    $('tbt').setAttribute('aria-pressed', v)
  }

  /** Asked early: this turn finishes and the next one follows. */
  const nextTurn = () => {
    if (show.paused) pause(false)
    show.skipHold = true
  }

  const stepBack = () => {
    if (show.phase === 'end') return goTo(show.match.rounds.length - 1, 99)
    goTo(
      show.roundIndex,
      show.phase === 'outro'
        ? show.round.beats.length - 1
        : show.phase === 'intro'
          ? -1
          : show.t > 0.75 && show.phase === 'beat'
            ? show.beatIndex
            : show.beatIndex - 1,
    )
  }

  const stepAhead = () => {
    if (show.turnByTurn && !show.paused && show.phase !== 'end' && show.phase !== 'intro') return nextTurn()
    if (show.phase === 'end') return
    goTo(show.roundIndex, show.phase === 'intro' ? 0 : show.phase === 'outro' ? 99 : show.beatIndex + 1)
  }

  const flashIcon = v => {
    const el = $('blink')
    el.innerHTML = icon(v ? 'pause' : 'play')
    el.className = ''
    void el.offsetWidth
    el.className = 'go'
  }

  let lastTap = { t: 0, side: 0 }

  const toggle = () => {
    if (show.held) return nextTurn()
    pause(!show.paused)
    flashIcon(show.paused)
  }

  $('pp').onclick = toggle
  $('pv').onclick = stepBack
  $('nx').onclick = stepAhead

  $('cv').onclick = e => {
    // On a phone, two quick taps on the left or right third go one beat back or ahead. The first tap already acted, so it is taken back.
    const x = (e.clientX - stageEl.getBoundingClientRect().left) / stageEl.clientWidth
    const side = x < 0.36 ? -1 : x > 0.64 ? 1 : 0
    const now = performance.now()
    const was = lastTap.was
    const twice = phone.matches && side && lastTap.side === side && now - lastTap.t < 400
    lastTap = { t: now, side, was: twice ? was : show.paused }
    if (!twice) return toggle()
    if (show.paused !== was) pause(was)
    side < 0 ? stepBack() : stepAhead()
    const k = $('skip')
    k.innerHTML = icon(side < 0 ? 'prev' : 'next') + `<span>beat ${Math.max(1, show.beatIndex + 1)}</span>`
    k.style.left = side < 0 ? 0 : 'auto'
    k.style.right = side < 0 ? 'auto' : 0
    k.className = ''
    void k.offsetWidth
    k.className = 'go'
    $('blink').className = ''
    navigator.vibrate?.(8)
  }

  $('spd').onclick = e => {
    // A tap changes the speed. The card about it opens for a finger that rests, and would swallow the next tap.
    e.stopPropagation()
    tooltips.hints.close()
    const b = e.target.closest('button')
    if (b)
      setSpeed(
        phone.matches && b.classList.contains('on')
          ? SPEEDS[(SPEEDS.indexOf(show.speed) + 1) % SPEEDS.length]
          : +b.dataset.v,
      )
  }

  $('tbt').onclick = () => setTurns(!show.turnByTurn)
  setSpeed(SPEEDS.includes(+keep('pace')) ? +keep('pace') : 1)
  setTurns(keep('turns') === '1')

  const unfoldLog = v => {
    $('log').classList.toggle('open', v)
    $('logb').setAttribute('aria-expanded', v)
    keep('log', v ? 1 : 0)
  }

  unfoldLog(keep('log') === '1')

  $('log').onclick = e => {
    const b = e.target.closest('button[data-b],rect[data-b]')
    if (b) goTo(show.roundIndex, +b.dataset.b)
    else if (e.target.closest('#logb')) unfoldLog(!$('log').classList.contains('open'))
  }

  /** To the last round that was fought. Who has seen it waits for the next one. */
  function goLive() {
    const last = show.match.rounds.length - 1
    if (last < 0 || show.finished[last]) seeking.standBy(last + 1)
    else beginRound(last)
  }

  $('jump').onclick = e => {
    const b = e.target.closest('button')
    if (!b || show.preview) return
    message('')
    if (b.dataset.i === 'end') beginFinale()
    else if (b.dataset.i === 'live') goLive()
    else beginRound(+b.dataset.i)
    pause(false)
  }

  const showSound = () => {
    const live = sound.on && sound.running
    // Browsers only allow sound after a tap, and any tap will do.
    const asks = sound.on && !live
    $('snd').innerHTML = icon(live ? 'sound' : 'mute') + (asks ? '<span>Tap for sound</span>' : '')
    $('snd').classList.toggle('asks', asks)
    $('snd').setAttribute('aria-label', live ? 'Mute' : 'Turn sound on')
    $('snd').classList.toggle('on', live)
    $('mus').classList.toggle('on', sound.songs)
    $('mus').setAttribute('aria-pressed', sound.songs)
    $('vol').value = sound.volume
  }

  const toggleSound = async () => {
    await sound.set(!sound.running)
    showSound()
  }

  $('snd').onclick = e => {
    e.stopPropagation()
    toggleSound()
  }

  $('mus').onclick = () => {
    sound.setMusic(!sound.songs)
    showSound()
  }

  $('vol').oninput = e => sound.setVolume(+e.target.value)

  const wakeSound = async e => {
    if (e.target?.id === 'snd') return
    if (sound.on && !sound.running) {
      await sound.unlock()
      showSound()
    }
  }

  addEventListener('pointerdown', wakeSound)
  addEventListener('keydown', wakeSound)
  showSound()
  sound.unlock().then(showSound)
  setTimeout(showSound, 600)

  const toggleFullScreen = () =>
    document.fullscreenElement ? document.exitFullscreen() : $('player').requestFullscreen?.()

  $('full').onclick = toggleFullScreen

  // The bar fades away in full screen while nobody moves the mouse.
  let idleTimer = 0

  const showControls = () => {
    $('player').classList.remove('idle')
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => !show.paused && $('player').classList.add('idle'), 2600)
  }

  $('player').addEventListener('pointermove', showControls)
  showControls()

  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea')) return
    const k = e.code
    const n = +(/^Digit([1-6])$/.exec(k)?.[1] || 0)
    if (k === 'Space' && e.target.closest?.('button,a')) return
    const act =
      {
        Space: toggle,
        ArrowRight: stepAhead,
        ArrowLeft: stepBack,
        KeyT: () => setTurns(!show.turnByTurn),
        KeyM: toggleSound,
        KeyF: toggleFullScreen,
        ArrowUp: () => setSpeed(Math.min(SPEEDS.at(-1), show.speed * 2)),
        ArrowDown: () => setSpeed(Math.max(SPEEDS[0], show.speed / 2)),
      }[k] ||
      (n && !show.preview && show.match?.rounds[n - 1]
        ? () => {
            message('')
            beginRound(n - 1)
            pause(false)
          }
        : null)
    if (act && show.match) {
      e.preventDefault()
      showControls()
      act()
    }
  })

  return { pause }
}
