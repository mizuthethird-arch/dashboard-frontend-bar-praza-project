// Asks for a link that sets a new password. The API answers the same whether or not the email
// belongs to the team, so the page shows the same screen for every answer that is not a refusal.
import { UNAVAILABLE_MESSAGE } from './api'
import { SERVER_ERROR_MESSAGE } from './magic-link'
import { attempt } from '../../shared/api/http'
import { MIN_PASSWORD_LENGTH } from './validation'

export const FORGOT_PATH = '/password/forgot'

export type ResetRefusalKind = 'rate-limited' | 'network' | 'server' | 'rejected'
export type ResetOutcome = { ok: true } | { ok: false; kind: ResetRefusalKind }

export async function requestPasswordReset(email: string): Promise<ResetOutcome> {
  const response = await attempt(FORGOT_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim() }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 200 || response.status === 202) return { ok: true }
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  if (response.status >= 500) return { ok: false, kind: 'server' }
  return { ok: false, kind: 'rejected' }
}

// The fixed messages for a refused request. The server's text is never shown.
export const RESET_RATE_LIMIT_MESSAGE = 'Demasiados intentos. Espera unos minutos.'
export const RESET_REJECTED_MESSAGE =
  'No pudimos enviar el enlace. Revisa el correo e inténtalo de nuevo.'

export function resetRefusalMessage(kind: ResetRefusalKind): string {
  if (kind === 'rate-limited') return RESET_RATE_LIMIT_MESSAGE
  if (kind === 'network') return UNAVAILABLE_MESSAGE
  if (kind === 'server') return SERVER_ERROR_MESSAGE
  return RESET_REJECTED_MESSAGE
}

export const RESET_PATH = '/password/reset'

export type ApplyOutcome =
  | { ok: true }
  | { ok: false; kind: 'invalid' | 'expired' | 'no-access' | 'rate-limited' | 'server' | 'network' }
  | { ok: false; kind: 'weak'; reasons: string[] }

// Sets the new password with the emailed token. The token and the password are sent in the body
// and never kept by the page. A success revokes every session the account has.
export async function resetPassword(token: string, newPassword: string): Promise<ApplyOutcome> {
  const response = await attempt(RESET_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 204) return { ok: true }
  if (response.status === 400) return { ok: false, kind: 'invalid' }
  if (response.status === 410) return { ok: false, kind: 'expired' }
  if (response.status === 403) return { ok: false, kind: 'no-access' }
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  if (response.status === 422)
    return { ok: false, kind: 'weak', reasons: await reasonsOf(response) }
  return { ok: false, kind: 'server' }
}

// The reasons are codes (for example too_short); anything that is not a text code is dropped.
async function reasonsOf(response: Response): Promise<string[]> {
  try {
    const body = (await response.json()) as { error?: { reasons?: unknown } }
    const reasons = body?.error?.reasons
    return Array.isArray(reasons) ? reasons.filter((r): r is string => typeof r === 'string') : []
  } catch {
    return []
  }
}

// The shortest password the reset form accepts. The API checks its own rules and says why in a 422.
export const RESET_MIN_LENGTH = MIN_PASSWORD_LENGTH
