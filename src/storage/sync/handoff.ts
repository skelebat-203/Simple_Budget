/**
 * Google sign-in for the Android app, through the phone's browser (no Google libraries, so the app stays fit for F-Droid).
 * The app opens the web version with a one-time public key; the web version signs in as usual and sends the result
 * back on the app's own link, locked to that key, so another app that catches the link can't read it.
 */

/** The app's own link scheme (also in AndroidManifest.xml). */
export const APP_RETURN_URL = 'dev.wyrcan.simplebudget://signin'
/** Start of the address fragment that asks the web version to sign in for the app. */
export const APP_SIGNIN_HASH = '#app-signin?'

const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const
const CIPHER = 'AES-GCM'
const KEY_BITS = 256
const IV_BYTES = 12

export interface HandoffRequest { key: string; state: string; pick: boolean }
export interface HandoffResult { token: string; expiresIn: number; scope?: string; sheetId?: string }

const toText = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const toBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

const publicText = async (k: CryptoKey) => toText(await crypto.subtle.exportKey('raw', k))
const sharedKey = async (mine: CryptoKey, theirs: string, use: 'encrypt' | 'decrypt') => crypto.subtle.deriveKey(
  { name: CURVE.name, public: await crypto.subtle.importKey('raw', toBytes(theirs), CURVE, false, []) },
  mine, { name: CIPHER, length: KEY_BITS }, false, [use])

/** App side: a new request, and the key that opens its answer (kept in memory only). */
export async function newRequest(pick: boolean): Promise<{ request: HandoffRequest; secret: CryptoKey }> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ['deriveKey'])
  return { request: { key: await publicText(pair.publicKey), state: crypto.randomUUID(), pick }, secret: pair.privateKey }
}

export const requestUrl = (webAppUrl: string, r: HandoffRequest) =>
  `${webAppUrl}${APP_SIGNIN_HASH}${new URLSearchParams({ k: r.key, s: r.state, ...(r.pick ? { pick: '1' } : {}) })}`

/** Web side: the request in the address, or null. */
export function readRequest(hash: string): HandoffRequest | null {
  if (!hash.startsWith(APP_SIGNIN_HASH)) return null
  const q = new URLSearchParams(hash.slice(APP_SIGNIN_HASH.length))
  const key = q.get('k'), state = q.get('s')
  return key && state ? { key, state, pick: q.get('pick') === '1' } : null
}

/** Web side: the link back to the app, with the result locked to the app's key. */
export async function returnUrl(r: HandoffRequest, result: HandoffResult): Promise<string> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ['deriveKey'])
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const data = await crypto.subtle.encrypt({ name: CIPHER, iv }, await sharedKey(pair.privateKey, r.key, 'encrypt'),
    new TextEncoder().encode(JSON.stringify(result)))
  return `${APP_RETURN_URL}?${new URLSearchParams({ s: r.state, k: await publicText(pair.publicKey), i: toText(iv), d: toText(data) })}`
}

/** App side: the result in a return link, or null when it isn't the answer to this request. */
export async function readReturn(url: string, r: HandoffRequest, secret: CryptoKey): Promise<HandoffResult | null> {
  if (!url.startsWith(`${APP_RETURN_URL}?`)) return null
  const q = new URLSearchParams(url.slice(APP_RETURN_URL.length + 1))
  if (q.get('s') !== r.state) return null
  try {
    const plain = await crypto.subtle.decrypt({ name: CIPHER, iv: toBytes(q.get('i') ?? '') },
      await sharedKey(secret, q.get('k') ?? '', 'decrypt'), toBytes(q.get('d') ?? ''))
    return JSON.parse(new TextDecoder().decode(plain)) as HandoffResult
  } catch { return null }
}
