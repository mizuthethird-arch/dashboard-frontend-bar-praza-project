// The magic-link calls. Both go through the shared auth wrapper, so they send the cookies and,
// on POST, the CSRF header. The link's token is never stored: it lives in the request body
// and in the route's memory until the verify answers.
import { send } from './http'
import { UNAVAILABLE_MESSAGE, toSession, type StaffSession } from './api'

export const MAGIC_LINK_REQUEST = '/magic-link'
export const MAGIC_LINK_VERIFY = '/magic-link/verify'

// The fixed messages for a refused request. The server's text is never shown.
export const RATE_LIMIT_LINK_MESSAGE = 'Demasiados intentos. Espera unos minutos.'
export const REJECTED_LINK_MESSAGE =
  'No pudimos enviar el enlace. Revisa el correo e inténtalo de nuevo.'

export function requestRefusalMessage(kind: 'rate-limited' | 'unavailable' | 'rejected'): string {
  if (kind === 'rate-limited') return RATE_LIMIT_LINK_MESSAGE
  if (kind === 'unavailable') return UNAVAILABLE_MESSAGE
  return REJECTED_LINK_MESSAGE
}

export type MagicRequestOutcome =
  { ok: true } | { ok: false; kind: 'rate-limited' | 'unavailable' | 'rejected' }

export type MagicVerifyOutcome =
  | { ok: true; session: StaffSession }
  | { ok: false; kind: 'invalid' | 'expired' | 'no-access' | 'unavailable' }

// Asks for a link. The API answers 202 whether or not the email belongs to the team, so the
// caller shows the same message for every 202.
export async function requestMagicLink(
  email: string,
  rememberDevice: boolean,
): Promise<MagicRequestOutcome> {
  const response = await send(MAGIC_LINK_REQUEST, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), remember_device: rememberDevice }),
  })
  if (!response) return { ok: false, kind: 'unavailable' }
  if (response.status === 202) return { ok: true }
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  if (response.status >= 500) return { ok: false, kind: 'unavailable' }
  return { ok: false, kind: 'rejected' }
}

// Exchanges a link's token for the session. The session is the API's cookies; the body is the
// visitor's profile, which the page keeps only long enough to choose where to go.
export async function verifyMagicLink(token: string): Promise<MagicVerifyOutcome> {
  const response = await send(MAGIC_LINK_VERIFY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  if (!response) return { ok: false, kind: 'unavailable' }
  if (response.status === 400) return { ok: false, kind: 'invalid' }
  if (response.status === 410) return { ok: false, kind: 'expired' }
  if (response.status === 403) return { ok: false, kind: 'no-access' }
  if (response.status !== 200) return { ok: false, kind: 'unavailable' }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    return { ok: false, kind: 'unavailable' }
  }
  const session = toSession(body)
  return session ? { ok: true, session } : { ok: false, kind: 'unavailable' }
}
