import { ApiError, unauthorizedError, type ApiErrorKind } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord, parseDate } from '../../auth/device'

export const DEVICES_PATH = '/api/v1/devices'
const PAIRING_CODES_PATH = `${DEVICES_PATH}/pairing-codes`

/** The kinds this page can pair. Other kinds of device are listed, but never made here. */
export const PAIRING_KINDS = ['console_tablet', 'staff_phone', 'display_screen'] as const
export type PairingKind = (typeof PAIRING_KINDS)[number]

const MAX_DEVICES = 100
const MAX_NAME_LENGTH = 80
const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PAIRING_CODE = /^[0-9]{6}$/

export type Device = {
  id: string
  name: string | null
  kind: string
  online: boolean
  lastSeenAt: Date | null
  revoked: boolean
}

/** A call that did not give the page what it asked for. The error's message is fixed copy. */
export type Failed = { ok: false; error: ApiError }
export type ListOutcome = { ok: true; devices: Device[] } | Failed
export type RevokeOutcome = { ok: true } | Failed
export type PairingCodeOutcome = { ok: true; code: string; expiresAt: Date } | Failed

/** A device name is 1 to 80 characters once its spaces at the ends are removed. */
export function isDeviceName(value: string): boolean {
  return value.trim() !== '' && value.length <= MAX_NAME_LENGTH
}

function failed(kind: ApiErrorKind): Failed {
  return { ok: false, error: new ApiError(kind) }
}

/** The failure a refused call stands for. Any status the page does not know is a server failure. */
function refusal(response: Response): Failed {
  if (response.status === 401) return { ok: false, error: unauthorizedError() }
  if (response.status === 403) return failed('forbidden')
  if (response.status === 429) return failed('rate-limited')
  return failed('server')
}

async function bodyOf(response: Response): Promise<unknown> {
  return response.json().catch(() => undefined)
}

// One row of the list. A row that does not have the shape the page draws fails the whole list.
function toDevice(row: unknown): Device | undefined {
  if (!isRecord(row)) return undefined
  const { id, name, kind, online, last_seen_at: lastSeen, revoked } = row
  if (typeof id !== 'string' || !DEVICE_ID.test(id)) return undefined
  if (name !== null && (typeof name !== 'string' || !isDeviceName(name))) return undefined
  if (typeof kind !== 'string' || kind === '') return undefined
  if (typeof online !== 'boolean' || typeof revoked !== 'boolean') return undefined
  const lastSeenAt = lastSeen === null ? null : parseDate(lastSeen)
  if (lastSeen !== null && lastSeenAt === null) return undefined
  return { id, name, kind, online, lastSeenAt, revoked }
}

function devicesOf(body: unknown): ListOutcome {
  const rows = isRecord(body) ? body.devices : undefined
  if (!Array.isArray(rows) || rows.length > MAX_DEVICES) return failed('contract')
  const devices: Device[] = []
  for (const row of rows) {
    const device = toDevice(row)
    if (!device) return failed('contract')
    devices.push(device)
  }
  const distinct = new Set(devices.map((device) => device.id))
  return distinct.size === devices.length ? { ok: true, devices } : failed('contract')
}

/** Lists the devices of the venue. The session cookies go with the call; nothing is kept here. */
export async function loadDevices(): Promise<ListOutcome> {
  const response = await attempt(DEVICES_PATH, { cache: 'no-store' })
  if (!(response instanceof Response)) return failed('network')
  if (!response.ok) return refusal(response)
  return devicesOf(await bodyOf(response))
}

/** Disconnects a device. A device the API no longer has counts as disconnected too. */
export async function revokeDevice(id: string, confirmation: string): Promise<RevokeOutcome> {
  if (!DEVICE_ID.test(id)) return failed('invalid')
  const response = await attempt(`${DEVICES_PATH}/${id}`, {
    method: 'DELETE',
    headers: { 'X-Pin-Confirmation': confirmation },
  })
  if (!(response instanceof Response)) return failed('network')
  if (response.status === 204 || response.status === 404) return { ok: true }
  return refusal(response)
}

function codeOf(body: unknown): PairingCodeOutcome {
  const record = isRecord(body) ? body : {}
  const expiresAt = parseDate(record.expires_at)
  if (typeof record.code !== 'string' || !PAIRING_CODE.test(record.code) || expiresAt === null) {
    return failed('contract')
  }
  return { ok: true, code: record.code, expiresAt }
}

/**
 * Asks for a six-digit code for a new device. The code is handed back to the caller only: it is
 * not stored or logged here.
 */
export async function createPairingCode(
  kind: PairingKind,
  name: string,
): Promise<PairingCodeOutcome> {
  const trimmed = name.trim()
  if (!PAIRING_KINDS.includes(kind) || !isDeviceName(trimmed)) return failed('invalid')
  const response = await attempt(PAIRING_CODES_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, name: trimmed }),
  })
  if (!(response instanceof Response)) return failed('network')
  if (response.status === 400) return failed('invalid')
  if (response.status !== 201) return refusal(response)
  return codeOf(await bodyOf(response))
}
