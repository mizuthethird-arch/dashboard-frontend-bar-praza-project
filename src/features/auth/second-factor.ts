import { AUTH_PATH, attempt, errorDetail } from '../../shared/api/http'
import type { SecondFactor } from './api'
import { isRecord } from './device'

const SECOND_FACTOR_PATH = `${AUTH_PATH}/second-factor`

/** What an owner has to do after the first step: set a factor up, or use one they have. */
export type SecondStep = { step: 'setup' | 'verify'; methods: string[] }
export type SecondFactorFailure = 'signed-out' | 'invalid-code' | 'rate-limited' | 'unavailable'
type Refused = { ok: false; kind: SecondFactorFailure }

const isSecondStep = (body: unknown): body is SecondStep =>
  isRecord(body) &&
  (body.step === 'setup' || body.step === 'verify') &&
  Array.isArray(body.methods) &&
  body.methods.every((method) => typeof method === 'string')

function refused(status: number, code: unknown): Refused {
  if (code === 'invalid_code') return { ok: false, kind: 'invalid-code' }
  if (status === 401) return { ok: false, kind: 'signed-out' }
  if (status === 429) return { ok: false, kind: 'rate-limited' }
  return { ok: false, kind: 'unavailable' }
}

/** Asks which second step is left. Signed out when the first one is missing or too old. */
export async function loadSecondFactor(): Promise<({ ok: true } & SecondStep) | Refused> {
  const response = await attempt(SECOND_FACTOR_PATH, { cache: 'no-store' })
  if (!(response instanceof Response)) return { ok: false, kind: 'unavailable' }
  if (!response.ok) return refused(response.status, undefined)
  const body: unknown = await response.json().catch(() => undefined)
  if (!isSecondStep(body)) return { ok: false, kind: 'unavailable' }
  return { ok: true, step: body.step, methods: body.methods }
}

/** Sends a code of the app or a recovery code. A right one opens the session. */
export async function sendSecondFactor(factor: SecondFactor): Promise<{ ok: true } | Refused> {
  const response = await attempt(SECOND_FACTOR_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(factor),
  })
  if (!(response instanceof Response)) return { ok: false, kind: 'unavailable' }
  if (response.ok) return { ok: true }
  const body: unknown = await response.json().catch(() => undefined)
  return refused(response.status, errorDetail(body, 'code'))
}
