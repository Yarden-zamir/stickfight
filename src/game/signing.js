// Keys and signatures of seats: ECDSA P-256 with SHA-256, from WebCrypto.
import { canon } from './canon.js'

const CURVE = { name: 'ECDSA', namedCurve: 'P-256' }
const ALGORITHM = { name: 'ECDSA', hash: 'SHA-256' }

const encode = bytes =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')

const decode = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0))

/** One key has one spelling. Otherwise the same player could look like two. */
export function isKey(value) {
  if (typeof value !== 'string' || !/^[\w-]{87}$/.test(value)) return false
  const bytes = decode(value)
  return bytes[0] === 4 && encode(bytes) === value
}

/** A new player: `key` is public, `secret` never leaves the store. */
export async function createIdentity() {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['sign', 'verify'])
  const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { key: encode(await crypto.subtle.exportKey('raw', pair.publicKey)), secret: d }
}

const signedText = data => new TextEncoder().encode(canon({ ...data, sig: undefined }))

export async function sign({ key, secret }, data) {
  const point = decode(key)
  const jwk = { kty: 'EC', crv: 'P-256', x: encode(point.slice(1, 33)), y: encode(point.slice(33)), d: secret }
  const privateKey = await crypto.subtle.importKey('jwk', jwk, CURVE, false, ['sign'])
  return { ...data, sig: encode(await crypto.subtle.sign(ALGORITHM, privateKey, signedText(data))) }
}

/** A function that tells whether a move was signed with this key. It never throws. */
export async function signatureCheck(key) {
  const publicKey = await crypto.subtle.importKey('raw', decode(key), CURVE, false, ['verify']).catch(() => null)
  return async data => {
    if (!publicKey || typeof data.sig !== 'string' || !/^[\w-]{86}$/.test(data.sig)) return false
    try {
      return await crypto.subtle.verify(ALGORITHM, publicKey, decode(data.sig), signedText(data))
    } catch {
      return false
    }
  }
}
