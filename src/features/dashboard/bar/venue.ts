import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt, errorDetail } from '../../../shared/api/http'
import { isRecord, parseDate } from '../../auth/device'
import { PIN_LENGTH } from '../../auth/pin-keys'

const VENUE_PATH = '/api/v1/venue'
const PIN_DIGITS = new RegExp(`^[0-9]{${PIN_LENGTH}}$`)

export const PROFILE_TEXTS = [
  'legal_name',
  'tax_id',
  'phone_e164',
  'address_line',
  'postal_code',
  'city',
  'maps_url',
  'instagram_url',
  'facebook_url',
] as const

export type ProfileText = (typeof PROFILE_TEXTS)[number]
export type Profile = Record<ProfileText, string | null> & {
  name: string
  country: string
  default_locale: 'es' | 'gl'
  timezone: string
}
export type ProfileChange = Partial<Omit<Profile, 'timezone'>>

export const TOGGLES = [
  'pay_at_pickup_enabled',
  'online_payment_enabled',
  'console_sound',
  'auto_soldout_at_zero',
  'demo_mode',
] as const

export type Toggle = (typeof TOGGLES)[number]
export type Settings = Record<Toggle, boolean>

export type AuditEntry = {
  action: string
  entity: string
  entity_id: string
  actor_id: string
  data: Record<string, unknown>
  request_id: string
  created_at: string
}

export type PinOutcome =
  | { ok: true; confirmation: string }
  | { ok: false; kind: 'wrong'; attemptsLeft: number | null }
  | { ok: false; kind: 'locked'; lockedUntil: Date | null }
  | { ok: false; kind: 'rate-limited' | 'session-ended' | 'forbidden' | 'failed' }

async function call(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await attempt(path, { cache: 'no-store', ...init })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 422) throw new ApiError('invalid')
  if (!response.ok) throw errorForStatus(response.status)
  return response.json().catch(() => undefined)
}

const patch = (path: string, change: object, confirmation: string) =>
  call(path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-Pin-Confirmation': confirmation },
    body: JSON.stringify(change),
  })

function toProfile(body: unknown): Profile {
  const valid =
    isRecord(body) &&
    typeof body.name === 'string' &&
    typeof body.country === 'string' &&
    typeof body.timezone === 'string' &&
    (body.default_locale === 'es' || body.default_locale === 'gl') &&
    PROFILE_TEXTS.every((key) => body[key] === null || typeof body[key] === 'string')
  if (!valid) throw new ApiError('contract')
  return body as Profile
}

function toSettings(body: unknown): Settings {
  if (!isRecord(body) || !TOGGLES.every((key) => typeof body[key] === 'boolean')) {
    throw new ApiError('contract')
  }
  return body as Settings
}

function isEntry(row: unknown): row is AuditEntry {
  return (
    isRecord(row) &&
    ['action', 'entity', 'entity_id', 'actor_id', 'request_id'].every(
      (key) => typeof row[key] === 'string',
    ) &&
    isRecord(row.data) &&
    parseDate(row.created_at) !== null
  )
}

export const loadProfile = async () => toProfile(await call(`${VENUE_PATH}/profile`))

export const saveProfile = async (change: ProfileChange, confirmation: string) =>
  toProfile(await patch(VENUE_PATH, change, confirmation))

export const loadSettings = async () => toSettings(await call(`${VENUE_PATH}/settings`))

export const saveSettings = async (change: Partial<Settings>, confirmation: string) =>
  toSettings(await patch(`${VENUE_PATH}/settings`, change, confirmation))

/** The latest 100 changes of the bar, newest first. */
export async function loadAudit(): Promise<AuditEntry[]> {
  const body = await call(`${VENUE_PATH}/audit?limit=100`)
  const entries = isRecord(body) ? body.entries : undefined
  if (!Array.isArray(entries) || !entries.every(isEntry)) throw new ApiError('contract')
  return entries
}

function pinRefusal(status: number, body: unknown): PinOutcome {
  if (status === 423) {
    return { ok: false, kind: 'locked', lockedUntil: parseDate(errorDetail(body, 'locked_until')) }
  }
  if (status === 401 && errorDetail(body, 'code') === 'wrong_pin') {
    const left = errorDetail(body, 'attempts_left')
    return { ok: false, kind: 'wrong', attemptsLeft: typeof left === 'number' ? left : null }
  }
  if (status === 401) return { ok: false, kind: 'session-ended' }
  if (status === 403) return { ok: false, kind: 'forbidden' }
  if (status === 429) return { ok: false, kind: 'rate-limited' }
  return { ok: false, kind: 'failed' }
}

/** Checks the signed-in person's PIN before a sensitive change. A malformed PIN is never sent. */
export async function confirmPin(pin: string): Promise<PinOutcome> {
  if (!PIN_DIGITS.test(pin)) return { ok: false, kind: 'failed' }
  const response = await attempt('/confirm-pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  })
  if (!(response instanceof Response)) return { ok: false, kind: 'failed' }
  const confirmation = response.headers.get('X-Pin-Confirmation')
  if (response.status === 204 && confirmation) return { ok: true, confirmation }
  return pinRefusal(response.status, await response.json().catch(() => undefined))
}
