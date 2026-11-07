// The staff sign-in call. The browser talks to the dev server, which forwards /api to the
// API (the API sends no CORS headers). Whatever the server says, the page only ever
// shows one of the fixed messages below: no account hints, no server internals.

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
export type LoginResult = { ok: true; token: string } | Refusal

const JWT_SHAPE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isJwt = (value: unknown): value is string =>
  typeof value === 'string' && JWT_SHAPE.test(value)

// The response field that carries the JWT is not fixed yet, so the token is the first
// JWT-shaped string at the top level of the body or one object down.
function findJwt(body: unknown) {
  if (!isRecord(body)) return undefined
  const values = Object.values(body)
  return values.find(isJwt) ?? values.filter(isRecord).flatMap(Object.values).find(isJwt)
}

function refusal(status: number): LoginResult {
  if (status === 429) return { ok: false, message: RATE_LIMIT_MESSAGE }
  if (status >= 500) return { ok: false, message: UNAVAILABLE_MESSAGE }
  const message = status === 401 ? INVALID_CREDENTIALS_MESSAGE : REJECTED_MESSAGE
  return { ok: false, message, invalidInput: true }
}

export async function login(email: string, password: string): Promise<LoginResult> {
  try {
    const response = await fetch(LOGIN_PATH, {
      method: 'POST',
      // The cookie that remembers the device is set by the API and kept by the browser.
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) return refusal(response.status)

    const token = findJwt(await response.json())
    return token ? { ok: true, token } : { ok: false, message: UNAVAILABLE_MESSAGE }
  } catch {
    return { ok: false, message: UNAVAILABLE_MESSAGE }
  }
}
