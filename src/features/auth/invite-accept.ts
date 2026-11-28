// Accepts a staff invitation: the visitor chooses a password and a PIN, and the API activates the
// account and signs them in. The token, password and PIN go in the body only; the page keeps none
// of them once the answer comes back. A 200 sets the session cookies and answers with the profile.
import { attempt, errorDetail } from '../../shared/api/http'
import { toSession, type StaffSession } from './api'

export const INVITE_ACCEPT_PATH = '/invite/accept'

// The password rules the invitation screen checks before sending. The API checks its own too.
export const INVITE_MIN_PASSWORD_LENGTH = 12
export const INVITE_MAX_PASSWORD_LENGTH = 128

// The API issues 43 URL-safe characters. Anything else is refused here, before any request.
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/

export function isInviteToken(value: string): boolean {
  return TOKEN_SHAPE.test(value)
}

export function isInvitePasswordLength(password: string): boolean {
  return (
    password.length >= INVITE_MIN_PASSWORD_LENGTH && password.length <= INVITE_MAX_PASSWORD_LENGTH
  )
}

export type InviteInput = { token: string; password: string; pin: string }

export type AcceptOutcome =
  | { ok: true; session: StaffSession }
  | { ok: false; kind: 'invalid' | 'expired' | 'no-access' | 'rate-limited' | 'server' | 'network' }
  | { ok: false; kind: 'weak'; field: 'password' | 'pin'; reasons: string[] }

// The error codes that map to a refusal of the link or the account. Anything else is a server failure.
const CODE_KINDS: Record<string, 'invalid' | 'expired' | 'no-access'> = {
  invalid_link: 'invalid',
  link_expired: 'expired',
  no_panel_access: 'no-access',
}

export async function acceptInvite(input: InviteInput): Promise<AcceptOutcome> {
  const response = await attempt(INVITE_ACCEPT_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: input.token, password: input.password, pin: input.pin }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 200) return sessionOutcome(response)
  return refusalOutcome(response)
}

async function sessionOutcome(response: Response): Promise<AcceptOutcome> {
  const session = toSession(await response.json().catch(() => undefined))
  return session ? { ok: true, session } : { ok: false, kind: 'server' }
}

async function refusalOutcome(response: Response): Promise<AcceptOutcome> {
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  const body = await response.json().catch(() => undefined)
  const code = errorDetail(body, 'code')
  if (typeof code === 'string' && Object.hasOwn(CODE_KINDS, code)) {
    return { ok: false, kind: CODE_KINDS[code] }
  }
  if (code === 'weak_password') return weakOutcome('password', body)
  if (code === 'weak_pin') return weakOutcome('pin', body)
  return { ok: false, kind: 'server' }
}

// The reasons are codes (for example too_common); anything that is not a text code is dropped.
function weakOutcome(field: 'password' | 'pin', body: unknown): AcceptOutcome {
  const reasons = errorDetail(body, 'reasons')
  const codes = Array.isArray(reasons)
    ? reasons.filter((r): r is string => typeof r === 'string')
    : []
  return { ok: false, kind: 'weak', field, reasons: codes }
}
