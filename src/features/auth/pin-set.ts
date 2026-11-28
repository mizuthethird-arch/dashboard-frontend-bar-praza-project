// Sets the visitor's own PIN. The new PIN goes in the request body only: it is not kept by the
// page, not stored, and cleared from the form once the answer comes back.
import { attempt } from '../../shared/api/http'

export const SET_PIN_PATH = '/api/v1/staff/me/pin'

export type SetPinOutcome =
  | { ok: true }
  | { ok: false; kind: 'pin-session' | 'rate-limited' | 'server' | 'network' }
  | { ok: false; kind: 'weak'; reasons: string[] }

export async function setPin(newPin: string): Promise<SetPinOutcome> {
  const response = await attempt(SET_PIN_PATH, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ new_pin: newPin }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 204) return { ok: true }
  if (response.status === 403) return { ok: false, kind: 'pin-session' }
  if (response.status === 429) return { ok: false, kind: 'rate-limited' }
  if (response.status === 422)
    return { ok: false, kind: 'weak', reasons: await reasonsOf(response) }
  return { ok: false, kind: 'server' }
}

// The reasons are codes (for example sequential); anything that is not a text code is dropped.
async function reasonsOf(response: Response): Promise<string[]> {
  try {
    const body = (await response.json()) as { error?: { reasons?: unknown } }
    const reasons = body?.error?.reasons
    return Array.isArray(reasons) ? reasons.filter((r): r is string => typeof r === 'string') : []
  } catch {
    return []
  }
}

// Each reason code the API gives for a weak PIN has a fixed sentence; unknown codes get the generic one.
const PIN_REASON_MESSAGES: Record<string, string> = {
  sequential: 'Evita los números seguidos.',
  repeated: 'Evita repetir el mismo número.',
  common: 'Ese PIN es demasiado común.',
}
const GENERIC_PIN_REASON = 'El PIN no es válido.'

export function pinReasonMessage(code: string): string {
  return Object.hasOwn(PIN_REASON_MESSAGES, code) ? PIN_REASON_MESSAGES[code] : GENERIC_PIN_REASON
}
