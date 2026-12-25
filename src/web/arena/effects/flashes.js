import { additive } from '../lib/materials.js'
import { clamp, easeOut, hot, random } from '../lib/math.js'
import { VUV } from '../lib/shaders.js'
import * as THREE from '../vendor/three.js'

export function createFlashes({ stage }) {
  const { scene, camera } = stage

  const makePool = (n, make) => {
    const list = Array.from({ length: n }, () => {
      const m = make()
      m.visible = false
      m.frustumCulled = false
      scene.add(m)
      return { m, l: 0 }
    })
    let i = 0
    return { list, next: () => list[i++ % n] }
  }

  const rings = makePool(
    16,
    () => new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 56), additive('#fff', { depthTest: false })),
  )

  const orbs = makePool(
    12,
    () =>
      new THREE.Mesh(
        new THREE.SphereGeometry(1, 28, 18),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          uniforms: { c: { value: new THREE.Color() }, a: { value: 1 } },
          vertexShader:
            'varying float f;void main(){vec4 m=modelViewMatrix*vec4(position,1.);f=1.-abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
          fragmentShader:
            'varying float f;uniform vec3 c;uniform float a;void main(){gl_FragColor=vec4(c*(pow(f,3.2)*1.25+.03)*a,a);}',
        }),
      ),
  )

  function ring(p, color, size, { flat = false, level = false, life = 0.5 } = {}) {
    const r = rings.next()
    Object.assign(r, { l: life, life, size, flat: flat || level })
    r.m.position.copy(p)
    if (level) r.m.rotation.set(-Math.PI / 2, 0, 0)
    else if (flat) {
      r.m.position.y = 0.06
      r.m.rotation.set(-Math.PI / 2, 0, 0)
    }
    r.c = hot(color, 1.35)
  }

  // The star of a contact: a spiky flash that faces the camera for a few frames.
  const stars = makePool(
    8,
    () =>
      new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          uniforms: { c: { value: new THREE.Color() }, a: { value: 1 }, seed: { value: 0 } },
          vertexShader: VUV,
          fragmentShader: `varying vec2 vUv;uniform vec3 c;uniform float a,seed;void main(){vec2 p=vUv*2.-1.;float r=length(p),q=atan(p.y,p.x),s=pow(.5+.5*cos(q*5.+seed),5.)*.62+pow(.5+.5*cos(q*8.-seed*2.),9.)*.38+.13,e=smoothstep(s,s*.45,r);gl_FragColor=vec4(mix(c,vec3(2.2),smoothstep(.34,.05,r))*e*a,e*a);}`,
        }),
      ),
  )

  function star(p, color, size, life = 0.16) {
    const r = stars.next()
    Object.assign(r, { l: life, life, size })
    r.m.position.copy(p)
    r.m.material.uniforms.c.value.copy(hot(color, 1.7))
    r.m.material.uniforms.seed.value = random(6)
  }

  function orb(p, color, size, life = 0.45) {
    const r = orbs.next()
    Object.assign(r, { l: life, life, size })
    r.m.position.copy(p)
    r.m.material.uniforms.c.value.copy(hot(color, 1.6))
  }

  /** Runs fn for every live member of a pool, with how far through its life it is. */
  function aging(pool, dt, fn) {
    for (const r of pool.list) {
      r.m.visible = r.l > 0
      if (r.l <= 0) continue
      r.l -= dt
      fn(r, 1 - clamp(r.l / r.life))
    }
  }

  const growRings = dt =>
    aging(rings, dt, (r, k) => {
      r.m.scale.setScalar(0.2 + r.size * easeOut(k))
      r.m.material.color.copy(r.c).multiplyScalar((1 - k) ** 1.5)
      if (!r.flat) r.m.quaternion.copy(camera.quaternion)
    })

  const growOrbs = dt =>
    aging(orbs, dt, (r, k) => {
      r.m.scale.setScalar(0.2 + r.size * easeOut(k))
      r.m.material.uniforms.a.value = (1 - k) ** 1.4
    })

  const growStars = dt =>
    aging(stars, dt, (r, k) => {
      r.m.scale.setScalar(r.size * (0.55 + 0.45 * easeOut(clamp(k * 3))))
      r.m.material.uniforms.a.value = (1 - k) ** 0.7
      r.m.quaternion.copy(camera.quaternion)
    })

  return { makePool, star, orb, ring, growRings, growOrbs, growStars, rings, orbs, stars }
}
