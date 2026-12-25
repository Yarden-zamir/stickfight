// Keys and signatures of seats: ECDSA P-256 with SHA-256, from WebCrypto.
const CURVE = { name: 'ECDSA', namedCurve: 'P-256' }
const ALGORITHM = { name: 'ECDSA', hash: 'SHA-256' }
const MAX_DEPTH = 16 // honest moves are 5 deep. Deeper ones could exhaust the stack of some readers and not of others

/** JSON with sorted keys and no spaces, so that everybody signs and hashes the same text. */
export function canon(value, depth = 0) {
  if (depth > MAX_DEPTH) throw new RangeError('too deep')
  if (Array.isArray(value)) return `[${value.map(item => canon(item ?? null, depth + 1)).join()}]`
  if (typeof value !== 'object' || value === null) return JSON.stringify(value)
  const keys = Object.keys(value).filter(key => value[key] !== undefined)
  return `{${keys
    .sort()
    .map(key => `${JSON.stringify(key)}:${canon(value[key], depth + 1)}`)
    .join()}}`
}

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
