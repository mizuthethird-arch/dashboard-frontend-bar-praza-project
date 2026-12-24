// The magic-link calls. Both go through the shared auth wrapper, so they send the cookies and,
// on POST, the CSRF header. The link's token and the typed code are never stored: they live in
// the request body and in the page's memory until the answer comes back.
import { attempt, errorDetail } from '../../shared/api/http'
import { UNAVAILABLE_MESSAGE, asksSecondStep, toSession, type StaffSession } from './api'

export const MAGIC_LINK_REQUEST = '/magic-link'
export const MAGIC_LINK_VERIFY = '/magic-link/verify'

// The fixed messages for a refused request. The server's text is never shown.
export const RATE_LIMIT_LINK_MESSAGE = 'Demasiados intentos. Espera unos minutos.'
export const REJECTED_LINK_MESSAGE =
  'No pudimos enviar el enlace. Revisa el correo e inténtalo de nuevo.'
export const SERVER_ERROR_MESSAGE =
  'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.'
export const NO_ACCESS_MESSAGE = 'Esta cuenta no tiene acceso al panel'

export type RequestKind = 'rate-limited' | 'network' | 'server' | 'rejected'

export function requestRefusalMessage(kind: RequestKind): string {
  if (kind === 'rate-limited') return RATE_LIMIT_LINK_MESSAGE
  if (kind === 'network') return UNAVAILABLE_MESSAGE
  if (kind === 'server') return SERVER_ERROR_MESSAGE
  return REJECTED_LINK_MESSAGE
}

export type MagicRequestOutcome = { ok: true } | { ok: false; kind: RequestKind }

// A link: a refused token is invalid or expired; a code: a wrong one counts attempts down.
export type LinkVerifyKind =
  'invalid' | 'expired' | 'no-access' | 'second-factor' | 'rate-limited' | 'server' | 'network'
export type MagicVerifyOutcome =
  { ok: true; session: StaffSession } | { ok: false; kind: LinkVerifyKind }

export type MagicCodeOutcome =
  | { ok: true; session: StaffSession }
  | { ok: false; kind: 'invalid-code'; attemptsLeft: number }
  | { ok: false; kind: Exclude<LinkVerifyKind, 'invalid'> }

// Asks for a link and a code. The API answers 202 whether or not the email belongs to the
// team, so the caller shows the same screen for every 202.
export async function requestMagicLink(
  email: string,
  rememberDevice: boolean,
): Promise<MagicRequestOutcome> {
  const response = await attempt(MAGIC_LINK_REQUEST, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), remember_device: rememberDevice }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 202) return { ok: true }
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  if (response.status >= 500) return { ok: false, kind: 'server' }
  return { ok: false, kind: 'rejected' }
}

// The body of a 200 is the profile; anything else is not a session.
async function sessionFrom(response: Response): Promise<StaffSession | undefined> {
  try {
    return toSession(await response.json())
  } catch {
    return undefined
  }
}

async function forbidden(response: Response) {
  const kind = (await asksSecondStep(response)) ? 'second-factor' : 'no-access'
  return { ok: false, kind } as const
}

// Exchanges a link's token for the session.
export async function verifyMagicLink(token: string): Promise<MagicVerifyOutcome> {
  const response = await attempt(MAGIC_LINK_VERIFY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 400) return { ok: false, kind: 'invalid' }
  if (response.status === 410) return { ok: false, kind: 'expired' }
  if (response.status === 403) return forbidden(response)
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  if (response.status !== 200) return { ok: false, kind: 'server' }
  const session = await sessionFrom(response)
  return session ? { ok: true, session } : { ok: false, kind: 'server' }
}

// Exchanges the six digits, typed for this email, for the session.
export async function verifyMagicCode(email: string, code: string): Promise<MagicCodeOutcome> {
  const response = await attempt(MAGIC_LINK_VERIFY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), code }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 400) {
    const body = await response.json().catch(() => undefined)
    const left = errorDetail(body, 'attempts_left')
    const attemptsLeft = typeof left === 'number' ? left : 0
    return { ok: false, kind: 'invalid-code', attemptsLeft }
  }
  if (response.status === 410) return { ok: false, kind: 'expired' }
  if (response.status === 403) return forbidden(response)
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  if (response.status !== 200) return { ok: false, kind: 'server' }
  const session = await sessionFrom(response)
  return session ? { ok: true, session } : { ok: false, kind: 'server' }
}

// The fixed message for a refused code. The server's text is never shown.
export function codeRefusalMessage(kind: 'rate-limited' | 'no-access' | 'server'): string {
  if (kind === 'rate-limited') return RATE_LIMIT_LINK_MESSAGE
  if (kind === 'no-access') return NO_ACCESS_MESSAGE
  return SERVER_ERROR_MESSAGE
}
