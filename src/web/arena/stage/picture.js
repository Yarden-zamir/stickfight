import { $ } from '../lib/dom.js'
import { V3, clamp } from '../lib/math.js'
import { calm } from '../lib/ring.js'
import { NOISE, VUV, clockU } from '../lib/shaders.js'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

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
    tDiffuse: { value: null },
    c: { value: new THREE.Vector2(0.5, 0.5) },
    blur: { value: 0 },
    ca: { value: 0 },
    inv: { value: 0 },
    flash: { value: 0 },
    lines: { value: 0 },
    t: clockU,
    asp: { value: 2 },
  }

  let composer
  let bloom

  if (renderer) {
    renderer.shadowMap.enabled = true
    renderer.toneMapping = THREE.NeutralToneMapping
    composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }),
    )
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.5, 1.1)
    const fxPass = new ShaderPass(
      new THREE.ShaderMaterial({
        uniforms: fx,
        vertexShader: VUV,
        fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec2 c;uniform float blur,ca,inv,flash,lines,t,asp;${NOISE}
      void main(){vec2 d=vUv-c;vec3 s=vec3(0.);if(blur>.002){for(int i=0;i<9;i++)s+=texture2D(tDiffuse,c+d*(1.-blur*float(i)/9.)).rgb;s/=9.;}else s=texture2D(tDiffuse,vUv).rgb;
      if(ca>.0005){s.r=mix(s.r,texture2D(tDiffuse,c+d*(1.+ca)).r,.8);s.b=mix(s.b,texture2D(tDiffuse,c+d*(1.-ca)).b,.8);}
      vec2 q=d*vec2(asp,1.);float r=length(q),a=atan(q.y,q.x);float l=step(.66,n(vec2(a*34.,floor(t*22.)*3.1)))*smoothstep(.34,.85,r);s=mix(s,vec3(1.),l*lines*.75);
      float lum=dot(s,vec3(.3,.59,.11));vec3 ink=vec3(step(lum,.5))*vec3(1.,.93,.7);s*=1.-smoothstep(.55,1.25,length(vUv-.5)*1.5)*.45;s+=flash;s=mix(s,ink,inv);gl_FragColor=vec4(s,1.);}`,
      }),
      'tDiffuse',
    )
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(bloom)
    composer.addPass(fxPass)
    composer.addPass(new OutputPass())
  }

  let quality = Math.min(devicePixelRatio || 1, 1.6)
  let slowFrames = 0

  function resize() {
    if (!renderer) return
    const w = stageEl.clientWidth
    const h = stageEl.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(quality)
    renderer.setSize(w, h, false)
    composer.setPixelRatio(quality)
    composer.setSize(w, h)
    camera.aspect = fx.asp.value = w / h
    camera.updateProjectionMatrix()
    scaleU.value = h * quality * 1.45
  }

  new ResizeObserver(resize).observe(stageEl)

  function render() {
    if (!renderer) return
    const p = screenPoint.copy(cameraLook).project(camera)
    fx.c.value.set(clamp(p.x * 0.5 + 0.5), clamp(p.y * 0.5 + 0.5))
    fx.blur.value = calm ? 0 : clamp(feel.punch * 0.13, 0, 0.2)
    fx.ca.value = calm ? 0 : clamp(feel.punch * 0.014 + feel.shake * 0.006, 0, 0.02)
    fx.inv.value = feel.negative > 0 && !calm ? 1 : 0
    fx.flash.value = feel.flash * 0.4
    fx.lines.value = clamp(feel.speedLines)
    composer.render()
  }

  /** Slow machine: render fewer pixels first, then drop the glow. */
  function keepUp(ms) {
    slowFrames = ms > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
    if (slowFrames <= 40) return
    slowFrames = 0
    if (quality > 0.75) {
      quality = Math.max(0.75, quality * 0.75)
      resize()
    } else if (bloom?.enabled) bloom.enabled = false
  }

  const pictureState = () => ({ quality, bloom: bloom?.enabled })

  return { renderer, render, keepUp, resize, pictureState }
}
