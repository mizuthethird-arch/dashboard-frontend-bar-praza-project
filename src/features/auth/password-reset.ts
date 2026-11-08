// Asks for a link that sets a new password. The API answers the same whether or not the email
// belongs to the team, so the page shows the same screen for every answer that is not a refusal.
import { UNAVAILABLE_MESSAGE } from './api'
import { SERVER_ERROR_MESSAGE } from './magic-link'
import { attempt } from './http'

export const FORGOT_PATH = '/api/v1/auth/password/forgot'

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
