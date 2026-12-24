import { API_BASE, attempt } from '../../shared/api/http'
import { asksSecondStep, toSession, type StaffSession } from './api'
import { isRecord } from './device'
import { GOOGLE_ATTEMPT_KEY, type GoogleAttempt } from './google-sign-in'

export const GOOGLE_FAILED_MESSAGE = 'No pudimos iniciar sesión con Google. Inténtalo de nuevo.'
export const GOOGLE_NO_ACCESS_MESSAGE = 'Esta cuenta no está en el equipo'

const GOOGLE_PATH = `${API_BASE}/auth/google`

/** The provider's error value, when it sent one. Its description is never read. */
export type CallbackParams = {
  code: string | null
  state: string | null
  providerError: string | null
}

export type GoogleFailure = 'cancelled' | 'failed' | 'no-access' | 'rate-limited' | 'unavailable'
export type GoogleOutcome =
  { ok: true; session: StaffSession } | { ok: false; kind: GoogleFailure | 'second-factor' }

/** The code and state the provider sent back. They leave the address before anything else runs. */
export function takeCallbackParams(): CallbackParams {
  const query = new URLSearchParams(window.location.search)
  window.history.replaceState(null, '', window.location.pathname)
  return {
    code: query.get('code'),
    state: query.get('state'),
    providerError: query.get('error'),
  }
}

export function googleCallbackLoader() {
  return { params: takeCallbackParams() }
}

function parseAttempt(raw: string | null): GoogleAttempt | null {
  if (raw === null) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(value)) return null
  const { state, nonce, verifier } = value
  if (typeof state !== 'string' || typeof nonce !== 'string' || typeof verifier !== 'string') {
    return null
  }
  return { state, nonce, verifier }
}

/** The attempt this tab started. It is removed from the session whatever it holds. */
export function takeAttempt(): GoogleAttempt | null {
  const raw = sessionStorage.getItem(GOOGLE_ATTEMPT_KEY)
  sessionStorage.removeItem(GOOGLE_ATTEMPT_KEY)
  return parseAttempt(raw)
}

// Compares every character, so the time taken does not show where two states first differ.
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let difference = 0
  for (let index = 0; index < a.length; index++) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index)
  }
  return difference === 0
}

async function answerOf(response: Response): Promise<GoogleOutcome> {
  if (response.status === 200) {
    const session = toSession(await response.json().catch(() => undefined))
    return session ? { ok: true, session } : { ok: false, kind: 'unavailable' }
  }
  if (response.status === 403) {
    return { ok: false, kind: (await asksSecondStep(response)) ? 'second-factor' : 'no-access' }
  }
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  if (response.status === 404 || response.status >= 500) return { ok: false, kind: 'unavailable' }
  return { ok: false, kind: 'failed' }
}

async function exchange(code: string, stored: GoogleAttempt): Promise<GoogleOutcome> {
  const response = await attempt(GOOGLE_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: stored.verifier,
      nonce: stored.nonce,
      surface: 'panel',
    }),
  })
  if (!(response instanceof Response)) return { ok: false, kind: 'unavailable' }
  return answerOf(response)
}

/** Checks the callback against the attempt, then exchanges the code. Nothing is sent when the check fails. */
export async function finishGoogleSignIn(
  params: CallbackParams,
  stored: GoogleAttempt | null,
): Promise<GoogleOutcome> {
  const { code, state, providerError } = params
  if (providerError === 'access_denied') return { ok: false, kind: 'cancelled' }
  if (providerError !== null || code === null || state === null)
    return { ok: false, kind: 'failed' }
  if (stored === null || !sameText(stored.state, state)) return { ok: false, kind: 'failed' }
  return exchange(code, stored)
}
