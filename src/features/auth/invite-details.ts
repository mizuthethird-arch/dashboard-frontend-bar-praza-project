// The invitation's details, read before the visitor types anything. The token is sent in the
// body and never kept: the page holds it in memory until the visitor accepts or leaves.
import { attempt, errorDetail } from '../../shared/api/http'

export const INVITE_DETAILS_PATH = '/invite/details'

const STATES = ['open', 'expired', 'used'] as const
export type InviteState = (typeof STATES)[number]

export type InviteDetails = {
  state: InviteState
  displayName: string
  email: string
  roleName: string
  invitedByName: string | null
  sentAt: string
  expiresAt: string
}

export type DetailsOutcome =
  | { ok: true; details: InviteDetails }
  | { ok: false; kind: 'invalid' | 'rate-limited' | 'network' | 'server' }

const NAME_MAX = 120
const EMAIL_MAX = 254
const ROLE_MAX = 64
const INSTANT_MAX = 40

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isBoundedText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value !== '' && value.length <= max

const isInstant = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= INSTANT_MAX && !Number.isNaN(Date.parse(value))

const isState = (value: unknown): value is InviteState =>
  typeof value === 'string' && (STATES as readonly string[]).includes(value)

// The inviter may be absent from the invitation; any other value that is not text is refused.
function inviterName(value: unknown): string | null | undefined {
  if (value === null) return null
  return isBoundedText(value, NAME_MAX) ? value : undefined
}

// Fields the page does not use are dropped; a field it does use must be present and in range.
export function toInviteDetails(body: unknown): InviteDetails | undefined {
  if (!isRecord(body)) return undefined
  const inviter = inviterName(body.invited_by_name)
  if (inviter === undefined) return undefined
  if (
    !isState(body.state) ||
    !isBoundedText(body.display_name, NAME_MAX) ||
    !isBoundedText(body.email, EMAIL_MAX) ||
    !isBoundedText(body.role_name, ROLE_MAX) ||
    !isInstant(body.sent_at) ||
    !isInstant(body.expires_at)
  ) {
    return undefined
  }
  return {
    state: body.state,
    displayName: body.display_name,
    email: body.email,
    roleName: body.role_name,
    invitedByName: inviter,
    sentAt: body.sent_at,
    expiresAt: body.expires_at,
  }
}

export async function loadInviteDetails(token: string): Promise<DetailsOutcome> {
  const response = await attempt(INVITE_DETAILS_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  const body = await response.json().catch(() => undefined)
  if (response.status === 200) {
    const details = toInviteDetails(body)
    return details ? { ok: true, details } : { ok: false, kind: 'server' }
  }
  return errorDetail(body, 'code') === 'invalid_link'
    ? { ok: false, kind: 'invalid' }
    : { ok: false, kind: 'server' }
}
