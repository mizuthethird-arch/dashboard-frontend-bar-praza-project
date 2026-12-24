import { AUTH_PATH, attempt, errorDetail } from '../../shared/api/http'

// The staff sign-in call, through the shared client: cookies, X-CSRF-Token and a timeout. Whatever the server says, the page only ever
// shows one of the fixed messages below: no account hints, no server internals.

// Who signed in, as the login answered. The session itself is the httpOnly cookies.
export type StaffSession = {
  user: { id: string; email: string; displayName: string }
  staff: { id: string; venueId: string; role: string }
}

export const LOGIN_PATH = `${AUTH_PATH}/login`

export const INVALID_CREDENTIALS_MESSAGE = 'Correo o contraseña incorrectos.'
export const INVALID_CODE_MESSAGE = 'El código no es válido. Comprueba la hora de tu móvil.'
export const RATE_LIMIT_MESSAGE = 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.'
export const REJECTED_MESSAGE = 'No pudimos iniciar sesión. Revisa tus datos e inténtalo de nuevo.'
export const UNAVAILABLE_MESSAGE =
  'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'

const SECOND_STEP_CODE = 'second_factor_required'

// invalidInput: the refusal is about what the visitor typed, so the fields are outlined.
// needsSecondFactor: the password is right and the account asks for a code too.
// secondStep: an owner goes on to the page of the second step.
type Refusal = {
  ok: false
  message: string
  invalidInput?: boolean
  needsSecondFactor?: boolean
  secondStep?: boolean
}
export type SecondFactor = { code: string } | { recovery_code: string }
export type AuthOutcome = { ok: true } | Refusal
export type LoginResult = { ok: true; session: StaffSession } | Refusal

/** Whether a refusal sends an owner to the second step. */
export async function asksSecondStep(response: Response): Promise<boolean> {
  const answer: unknown = await response.json().catch(() => undefined)
  return errorDetail(answer, 'code') === SECOND_STEP_CODE
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

/** Whether a value is text no longer than max. */
function isShort(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.length <= max
}

/** Reads a sign-in body (user and staff membership). Anything else, or any field that is not short text, is not a sign-in. */
export function toSession(body: unknown): StaffSession | undefined {
  if (!isRecord(body) || !isRecord(body.user) || !isRecord(body.staff)) return undefined
  const { user, staff } = body
  const fields = [user.id, user.email, user.displayName, staff.id, staff.venueId, staff.role]
  const limits = [64, 254, 120, 64, 64, 32]
  if (!fields.every(isText) || !fields.every((field, index) => isShort(field, limits[index]))) {
    return undefined
  }
  const [id, email, displayName, staffId, venueId, role] = fields
  return { user: { id, email, displayName }, staff: { id: staffId, venueId, role } }
}

function refusal(status: number, code: unknown): LoginResult {
  if (code === 'mfa_required') return { ok: false, message: '', needsSecondFactor: true }
  if (code === SECOND_STEP_CODE) return { ok: false, message: '', secondStep: true }
  if (code === 'invalid_code') return { ok: false, message: INVALID_CODE_MESSAGE }
  if (status === 429) return { ok: false, message: RATE_LIMIT_MESSAGE }
  if (status >= 500) return { ok: false, message: UNAVAILABLE_MESSAGE }
  const message = status === 401 ? INVALID_CREDENTIALS_MESSAGE : REJECTED_MESSAGE
  return { ok: false, message, invalidInput: true }
}

// rememberDevice asks the API to set the device cookie that unlocks the PIN screen next time.
export async function login(
  email: string,
  password: string,
  rememberDevice = false,
  factor?: SecondFactor,
): Promise<LoginResult> {
  const response = await attempt(LOGIN_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email.trim(),
      password,
      remember_device: rememberDevice,
      ...factor,
    }),
  })
  if (!(response instanceof Response)) return { ok: false, message: UNAVAILABLE_MESSAGE }
  const answer: unknown = await response.json().catch(() => undefined)
  if (!response.ok) return refusal(response.status, errorDetail(answer, 'code'))

  const session = toSession(answer)
  return session ? { ok: true, session } : { ok: false, message: UNAVAILABLE_MESSAGE }
}
