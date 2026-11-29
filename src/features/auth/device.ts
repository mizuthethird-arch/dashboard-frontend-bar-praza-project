import { announceAuthEvent } from './auth-sync'
import { errorDetail, send } from '../../shared/api/http'

// The remembered device, as the PIN screen shows it. The token itself is an HttpOnly cookie
// (__Secure-bp_dev): the page never sees it, and nothing about it is kept in the browser.
export type RememberedDevice = {
  name: string
  initials: string
  displayName: string
  emailMasked: string
  lockedUntil: Date | null
}

export type DeviceState =
  { kind: 'remembered'; device: RememberedDevice } | { kind: 'none' } | { kind: 'revoked' }

export type PinOutcome =
  | { ok: true }
  | { ok: false; kind: 'wrong'; attemptsLeft: number }
  | { ok: false; kind: 'locked'; lockedUntil: Date | null }
  | { ok: false; kind: 'revoked' }
  | { ok: false; kind: 'rate-limited'; retryAfterSeconds: number }
  | { ok: false; kind: 'unreachable' }

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

export function parseDate(value: unknown): Date | null {
  if (!isText(value)) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

// A rate limit never keeps the keypad off longer than an hour, whatever the header says.
const MAX_RETRY_SECONDS = 3600

// The seconds a refused call asks the page to wait, from its Retry-After header.
export function retryAfterSeconds(response: Response): number {
  const seconds = Number(response.headers.get('Retry-After'))
  const usable = Number.isFinite(seconds) && seconds > 0
  return usable ? Math.min(Math.ceil(seconds), MAX_RETRY_SECONDS) : 60
}

// The name a device gets before anyone has named it.
const UNNAMED_DEVICE = 'Este navegador'

// A remembered device must carry the person's initials and display name, and the masked
// email. Anything missing means the PIN screen cannot be shown safely, so it is not. The
// device name is null for a device nobody has named yet, so it gets a fixed label.
function toDevice(body: unknown): RememberedDevice | undefined {
  if (!isRecord(body) || !isRecord(body.device) || !isRecord(body.staff)) return undefined
  const { device, staff } = body
  const fields = [staff.initials, staff.display_name, staff.email_masked]
  if (!fields.every(isText) || !isWithin(staff.initials, 4) || !isWithin(staff.display_name, 120))
    return undefined
  if (!isWithin(staff.email_masked, 254)) return undefined
  const [initials, displayName, emailMasked] = fields
  const name = isText(device.name) && isWithin(device.name, 120) ? device.name : UNNAMED_DEVICE
  return { name, initials, displayName, emailMasked, lockedUntil: parseDate(body.locked_until) }
}

function isWithin(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.length <= max
}

async function bodyOf(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

function errorCode(body: unknown): string | undefined {
  if (!isRecord(body) || !isRecord(body.error)) return undefined
  return isText(body.error.code) ? body.error.code : undefined
}

// Asks the API whether this browser has a remembered device. An unreachable API, or any
// answer the page does not know, counts as no remembered device.
export async function readDevice(): Promise<DeviceState> {
  const response = await send('/device', { cache: 'no-store' })
  if (response?.status === 401) return { kind: 'revoked' }
  if (response?.status !== 200) return { kind: 'none' }
  const device = toDevice(await bodyOf(response))
  return device ? { kind: 'remembered', device } : { kind: 'none' }
}

export async function pinSignIn(pin: string): Promise<PinOutcome> {
  const response = await send('/pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  })
  if (!response) return { ok: false, kind: 'unreachable' }
  if (response.ok) return { ok: true }

  const body = await bodyOf(response)
  if (response.status === 423) {
    return {
      ok: false,
      kind: 'locked',
      lockedUntil: parseDate(errorDetail(body, 'locked_until')),
    }
  }
  if (response.status === 429) {
    return { ok: false, kind: 'rate-limited', retryAfterSeconds: retryAfterSeconds(response) }
  }
  if (response.status === 401) {
    if (errorCode(body) === 'device_revoked') return { ok: false, kind: 'revoked' }
    const left = errorDetail(body, 'attempts_left')
    const attemptsLeft = typeof left === 'number' && Number.isInteger(left) && left >= 0 ? left : 0
    return { ok: false, kind: 'wrong', attemptsLeft }
  }
  return { ok: false, kind: 'unreachable' }
}

// Forgets this device on the API, which revokes it and clears its cookie.
export async function forgetDevice(): Promise<boolean> {
  const response = await send('/device', { method: 'DELETE' })
  // 401 and 404 mean the API no longer has this device, which is what was asked for.
  const forgotten = response !== null && [204, 401, 404].includes(response.status)
  if (forgotten) announceAuthEvent('device-forgotten')
  return forgotten
}
