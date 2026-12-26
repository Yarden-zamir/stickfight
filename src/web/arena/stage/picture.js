import { $ } from '../lib/dom.js'
import { V3, clamp } from '../lib/math.js'
import { calm } from '../lib/ring.js'
import { NOISE, VUV, clockU } from '../lib/shaders.js'
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { createGlow } from './glow.js'

export function createPicture({ canvas, stage, stageEl, sparkles, feel }) {
  const { scene, camera, cameraLook } = stage
  const { scaleU } = sparkles

  // Scratch values, so that a frame allocates little
  const screenPoint = V3()

  const renderer = makeRenderer()

  function makeRenderer() {
    try {
      return new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    } catch {
      $('msg').innerHTML = '<b>This browser has no 3D support</b><span>The decks below still update live.</span>'
      return null
    }
  }

  const fx = {
    seen: { value: null }, // the scene as it was drawn
    glow: { value: null },
    glows: { value: 1 },
    c: { value: new THREE.Vector2(0.5, 0.5) },
    blur: { value: 0 },
    ca: { value: 0 },
    inv: { value: 0 },
    flash: { value: 0 },
    lines: { value: 0 },
    t: clockU,
    asp: { value: 2 },
  }

  let drawn // the scene, before the last pass
  let glow
  let last // from the drawn scene to the screen in one go: glow, blur, lines, flash, tones and colors

  if (renderer) {
    renderer.shadowMap.enabled = true
    renderer.toneMapping = THREE.NeutralToneMapping
    drawn = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    glow = createGlow(renderer)
    fx.seen.value = drawn.texture
    fx.glow.value = glow.texture
    last = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: fx,
        depthTest: false,
        depthWrite: false,
        vertexShader: VUV,
        fragmentShader: `varying vec2 vUv;uniform sampler2D seen,glow;uniform vec2 c;uniform float glows,blur,ca,inv,flash,lines,t,asp;${NOISE}
      vec3 at(vec2 p){return texture2D(seen,p).rgb+texture2D(glow,p).rgb*glows;}
      void main(){vec2 d=vUv-c;vec3 s=vec3(0.);if(blur>.002){for(int i=0;i<9;i++)s+=at(c+d*(1.-blur*float(i)/9.));s/=9.;}else s=at(vUv);
      if(ca>.0005){s.r=mix(s.r,at(c+d*(1.+ca)).r,.8);s.b=mix(s.b,at(c+d*(1.-ca)).b,.8);}
      vec2 q=d*vec2(asp,1.);float r=length(q),a=atan(q.y,q.x);float l=step(.66,n(vec2(a*34.,floor(t*22.)*3.1)))*smoothstep(.34,.85,r);s=mix(s,vec3(1.),l*lines*.75);
      float lum=dot(s,vec3(.3,.59,.11));vec3 ink=vec3(step(lum,.5))*vec3(1.,.93,.7);s*=1.-smoothstep(.55,1.25,length(vUv-.5)*1.5)*.45;s+=flash;s=mix(s,ink,inv);gl_FragColor=vec4(s,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
      }),
    )
  }

  let quality = Math.min(devicePixelRatio || 1, 1.6)
  let size = '' // of the stage and the picture in it. Empty while the stage is closed
  let inView = true

  function resize() {
    if (!renderer) return
    const w = stageEl.clientWidth
    const h = stageEl.clientHeight
    const next = w && h ? [w, h, quality].join() : ''
    if (next === size) return
    size = next
    if (!size) return
    renderer.setPixelRatio(quality)
    renderer.setSize(w, h, false)
    const [wide, high] = [Math.floor(w * quality), Math.floor(h * quality)]
    drawn.setSize(wide, high)
    glow.setSize(wide, high)
    camera.aspect = fx.asp.value = w / h
    camera.updateProjectionMatrix()
    scaleU.value = h * quality * 1.45
  }

  // A new size empties the canvas, so the picture is drawn again before anybody sees that.
  new ResizeObserver(() => {
    const before = size
    resize()
    if (size && size !== before) render()
  }).observe(stageEl)
  new IntersectionObserver(entries => (inView = entries.at(-1).isIntersecting)).observe(stageEl)

  // The browser may take the graphics card away and give it back, as phones do. The canvas is empty then.
  canvas.addEventListener('webglcontextrestored', () => {
    warmFor = null
    render()
  })

  /** Whether any of the picture is on the screen, and not below the fold or on a closed stage. */
  const isSeen = () => inView && size !== '' && !document.hidden

  const WARM = 5 // milliseconds per frame
  let warmFor = null
  let cold = []

  /**
   * Everything that a round can show gets its shaders at its start. Made on first sight, they would stop the fight for
   * a moment. A few in every frame, after the picture, so that the first one comes as soon as it can.
   */
  function warmUp() {
    if (warmFor !== stage.shownMap()) {
      warmFor = stage.shownMap()
      cold = [...scene.children]
    }
    if (!cold.length) return
    const end = performance.now() + WARM
    renderer.setRenderTarget(drawn) // a shader belongs to the kind of picture that it draws on
    while (cold.length && performance.now() < end) renderer.compile(cold.pop(), camera, scene)
    renderer.setRenderTarget(null)
  }

  function render() {
    if (!renderer) return
    const p = screenPoint.copy(cameraLook).project(camera)
    fx.c.value.set(clamp(p.x * 0.5 + 0.5), clamp(p.y * 0.5 + 0.5))
    fx.blur.value = calm ? 0 : clamp(feel.punch * 0.13, 0, 0.2)
    fx.ca.value = calm ? 0 : clamp(feel.punch * 0.014 + feel.shake * 0.006, 0, 0.02)
    fx.inv.value = feel.negative > 0 && !calm ? 1 : 0
    fx.flash.value = feel.flash * 0.4
    fx.lines.value = clamp(feel.speedLines)
    renderer.setRenderTarget(drawn)
    renderer.render(scene, camera)
    if (fx.glows.value) glow.render(drawn.texture)
    renderer.setRenderTarget(null)
    last.render(renderer)
    warmUp()
  }

  const SLOW = 26 // milliseconds
  const PROOF = 60 // frames that tell whether a step helped
  let slowFrames = 0
  let pace = 0 // milliseconds per frame, evened out
  let trial = null // the last step: how fast it was before, and how to take it back
  let settled = false

  /** Slow machine: fewer pixels first, then no glow. A step that makes nothing faster is taken back, like on a phone that saves its battery. */
  function keepUp(ms) {
    if (settled) return
    pace = pace ? pace + (ms - pace) * 0.05 : ms
    if (trial) {
      if (++trial.frames < PROOF) return
      const helped = pace < trial.pace * 0.9
      if (!helped) {
        trial.undo()
        settled = true
      }
      trial = null
      slowFrames = 0
      return
    }
    slowFrames = ms > SLOW ? slowFrames + 1 : Math.max(0, slowFrames - 1)
    if (slowFrames <= 40) return
    const before = quality
    if (quality > 0.75) setQuality(Math.max(0.75, quality * 0.75))
    else if (fx.glows.value) fx.glows.value = 0
    else return void (settled = true)
    trial = { frames: 0, pace, undo: () => (quality === before ? (fx.glows.value = 1) : setQuality(before)) }
  }

  function setQuality(value) {
    quality = value
    resize()
  }

  const pictureState = () => ({ quality, bloom: !!fx.glows.value })

  return { renderer, isSeen, size: () => size, render, keepUp, resize, pictureState }
}
