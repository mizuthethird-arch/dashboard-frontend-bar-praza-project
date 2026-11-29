import { attempt, errorDetail, reasonCodes } from '../../shared/api/http'
import { toSession, type StaffSession } from './api'
import { MIN_PASSWORD_LENGTH } from './validation'

export const INVITE_ACCEPT_PATH = '/invite/accept'

/** Checked before sending; the API checks its own too. */
export const INVITE_MIN_PASSWORD_LENGTH = MIN_PASSWORD_LENGTH
export const INVITE_MAX_PASSWORD_LENGTH = 128
export const INVITE_MAX_DISPLAY_NAME_LENGTH = 80

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/

export function isInviteToken(value: string): boolean {
  return TOKEN_SHAPE.test(value)
}

export function isInvitePasswordLength(password: string): boolean {
  return (
    password.length >= INVITE_MIN_PASSWORD_LENGTH && password.length <= INVITE_MAX_PASSWORD_LENGTH
  )
}

/** Checked on the trimmed name: between one character and the longest name the API keeps. */
export function isInviteDisplayName(name: string): boolean {
  return name.length >= 1 && name.length <= INVITE_MAX_DISPLAY_NAME_LENGTH
}

export type InviteInput = { token: string; password: string; pin: string; displayName: string }

export type AcceptOutcome =
  | { ok: true; session: StaffSession }
  | { ok: false; kind: 'invalid' | 'expired' | 'no-access' | 'rate-limited' | 'server' | 'network' }
  | { ok: false; kind: 'weak'; field: 'password' | 'pin'; reasons: string[] }

const CODE_KINDS: Record<string, 'invalid' | 'expired' | 'no-access'> = {
  invalid_link: 'invalid',
  link_expired: 'expired',
  no_panel_access: 'no-access',
}

export async function acceptInvite(input: InviteInput): Promise<AcceptOutcome> {
  const response = await attempt(INVITE_ACCEPT_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: input.token,
      password: input.password,
      pin: input.pin,
      display_name: input.displayName,
    }),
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

function weakOutcome(field: 'password' | 'pin', body: unknown): AcceptOutcome {
  return { ok: false, kind: 'weak', field, reasons: reasonCodes(body) }
}
