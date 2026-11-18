// The staff sign-in call. The browser talks to the dev server, which forwards /api to the
// API (the API sends no CORS headers). Whatever the server says, the page only ever
// shows one of the fixed messages below: no account hints, no server internals.

// Who signed in, as the login answered. The session itself is the httpOnly cookies.
export type StaffSession = {
  user: { id: string; email: string; displayName: string }
  staff: { id: string; venueId: string; role: string }
}

export const LOGIN_PATH = '/api/v1/staff/auth/login'
const TIMEOUT_MS = 10_000

export const INVALID_CREDENTIALS_MESSAGE = 'Correo o contraseña incorrectos.'
export const RATE_LIMIT_MESSAGE = 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.'
export const REJECTED_MESSAGE = 'No pudimos iniciar sesión. Revisa tus datos e inténtalo de nuevo.'
export const UNAVAILABLE_MESSAGE =
  'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'

// invalidInput: the refusal is about what the visitor typed, so the fields are outlined.
type Refusal = { ok: false; message: string; invalidInput?: boolean }
export type AuthOutcome = { ok: true } | Refusal
export type LoginResult = { ok: true; session: StaffSession } | Refusal

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

/** Whether a value is text no longer than max. */
function isShort(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.length <= max
}

// A successful login answers with the user and the staff membership; GET /me answers with the
// same two as staff_member and a top-level role. Anything else, or any
// field that is not text, is not a sign-in; fields the page does not use are dropped.
export function toSession(body: unknown): StaffSession | undefined {
  if (!isRecord(body) || !isRecord(body.user)) return undefined
  const { user } = body
  const staff = isRecord(body.staff)
    ? body.staff
    : isRecord(body.staff_member)
      ? { ...body.staff_member, role: body.role }
      : undefined
  if (!staff) return undefined
  const fields = [user.id, user.email, user.displayName, staff.id, staff.venueId, staff.role]
  const limits = [64, 254, 120, 64, 64, 32]
  if (!fields.every(isText) || !fields.every((field, index) => isShort(field, limits[index]))) {
    return undefined
  }
  const [id, email, displayName, staffId, venueId, role] = fields
  return { user: { id, email, displayName }, staff: { id: staffId, venueId, role } }
}

function refusal(status: number): LoginResult {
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
): Promise<LoginResult> {
  try {
    const response = await fetch(LOGIN_PATH, {
      method: 'POST',
      // The `sid` cookie that remembers the device is set by the API and kept by the browser.
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, remember_device: rememberDevice }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) return refusal(response.status)

    const session = toSession(await response.json())
    return session ? { ok: true, session } : { ok: false, message: UNAVAILABLE_MESSAGE }
  } catch {
    return { ok: false, message: UNAVAILABLE_MESSAGE }
  }
}
