import { VUV } from '../lib/shaders.js'
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const STRENGTH = 0.468 // of each blur
const THRESHOLD = 1.1 // only what is brighter than white glows
/** The taps of each blur. Every one works on a picture half as large as the one before. */
const BLURS = [6, 10, 14, 18, 22]
const ACROSS = new THREE.Vector2(1, 0)
const DOWN = new THREE.Vector2(0, 1)

const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
const pass = (uniforms, fragmentShader) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VUV, fragmentShader: 'varying vec2 vUv;' + fragmentShader })

/** A Gauss curve. Two neighbours are read at once, at the point between them that weighs them right. */
function blurPass(taps) {
  const sigma = taps / 3
  const weight = i => (i < taps ? (0.39894 * Math.exp((-0.5 * i * i) / sigma ** 2)) / sigma : 0)
  const pairs = Array.from({ length: Math.floor(taps / 2) }, (_, k) => {
    const [i, w1, w2] = [k * 2 + 1, weight(k * 2 + 1), weight(k * 2 + 2)]
    return new THREE.Vector2((i * w1 + (i + 1) * w2) / (w1 + w2), w1 + w2)
  })
  return pass(
    { from: { value: null }, size: { value: new THREE.Vector2() }, way: { value: ACROSS }, pairs: { value: pairs } },
    `uniform sampler2D from;uniform vec2 size,way,pairs[${pairs.length}];void main(){vec3 s=texture2D(from,vUv).rgb*${weight(0).toFixed(8)};
    for(int i=0;i<${pairs.length};i++){vec2 o=way/size*pairs[i].x;s+=(texture2D(from,vUv+o).rgb+texture2D(from,vUv-o).rgb)*pairs[i].y;}gl_FragColor=vec4(s,1.);}`,
  )
}

/** The glow around everything bright, as a picture of its own that is added at the very end. */
export function createGlow(renderer) {
  const quad = new FullScreenQuad()
  const bright = target()
  const steps = BLURS.map(taps => ({ across: target(), down: target(), blur: blurPass(taps) }))
  const light = pass(
    { from: { value: null } },
    `uniform sampler2D from;void main(){vec4 s=clamp(texture2D(from,vUv),0.,65504.);gl_FragColor=s*smoothstep(${THRESHOLD},${THRESHOLD + 0.01},dot(s.rgb,vec3(.2126729,.7151522,.0721750)));}`,
  )
  const sum = pass(
    Object.fromEntries(steps.map(({ down }, i) => [`m${i}`, { value: down.texture }])),
    `${steps.map((_, i) => `uniform sampler2D m${i};`).join('')}void main(){gl_FragColor=vec4(${STRENGTH}*(${steps
      .map((_, i) => `texture2D(m${i},vUv).rgb`)
      .join('+')}),1.);}`,
  )

  function draw(material, onto) {
    quad.material = material
    renderer.setRenderTarget(onto)
    quad.render(renderer)
  }

  function setSize(width, height) {
    let [w, h] = [Math.round(width / 2), Math.round(height / 2)]
    bright.setSize(w, h)
    for (const { across, down, blur } of steps) {
      across.setSize(w, h)
      down.setSize(w, h)
      blur.uniforms.size.value.set(w, h)
      ;[w, h] = [Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))]
    }
  }

  /** Reads a picture and leaves its glow in `texture`. */
  function render(picture) {
    light.uniforms.from.value = picture
    draw(light, bright)
    let from = bright
    for (const { across, down, blur } of steps) {
      const { uniforms } = blur
      uniforms.from.value = from.texture
      uniforms.way.value = ACROSS
      draw(blur, across)
      uniforms.from.value = across.texture
      uniforms.way.value = DOWN
      draw(blur, down)
      from = down
    }
    draw(sum, steps[0].across)
  }

  return { render, setSize, texture: steps[0].across.texture }
}
