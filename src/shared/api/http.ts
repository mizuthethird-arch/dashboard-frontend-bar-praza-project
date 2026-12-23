// The one place the staff app calls /api/v1/staff/auth. Every call sends the visitor's
// cookies. The page never reads a token: the access, refresh and device cookies are
// HttpOnly, so JavaScript cannot see them, and only the CSRF cookie is readable.
/** Every API path starts here; Caddy and the dev server send it to the API, never to the page. */
export const API_BASE = '/api/v1'
export const AUTH_PATH = `${API_BASE}/staff/auth`
const CSRF_COOKIE = 'bp_csrf'
const CSRF_HEADER = 'X-CSRF-Token'
const TIMEOUT_MS = 10_000

export function csrfToken(): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )(?:__Host-)?${CSRF_COOKIE}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : ''
}

// What a call came back with: an answer, or why there was none. A network failure and a
// timeout are real connection problems; an answer, whatever its status, is not.
export type Attempt = Response | 'network' | 'timeout'

// The CSRF cookie is missing before the first sign-in and after a refresh that failed (the
// API clears it with the session). The API sets it again on GET /csrf, so ask for it first.
async function ensureCsrfToken(): Promise<string> {
  const current = csrfToken()
  if (current !== '') return current
  await fetch(`${AUTH_PATH}/csrf`, {
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return csrfToken()
}

export async function attempt(
  path: string,
  init: RequestInit = {},
  timeoutMs = TIMEOUT_MS,
): Promise<Attempt> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = { Accept: 'application/json' }
  try {
    if (method !== 'GET') headers[CSRF_HEADER] = await ensureCsrfToken()
    // Paths under API_BASE are used as they are; other paths are relative to the staff auth API.
    const url = path.startsWith(`${API_BASE}/`) ? path : `${AUTH_PATH}${path}`
    return await fetch(url, {
      ...init,
      credentials: 'include',
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    return error instanceof DOMException && error.name === 'TimeoutError' ? 'timeout' : 'network'
  }
}

// A detail the API puts inside the error object of a refusal, such as attempts_left or
// locked_until. Undefined when the body has no error object or no such detail.
export function errorDetail(body: unknown, key: string): unknown {
  const error = (body as { error?: unknown } | null | undefined)?.error
  return typeof error === 'object' && error !== null
    ? (error as Record<string, unknown>)[key]
    : undefined
}

/** The text codes in a refusal's error.reasons; anything else is dropped. */
export function reasonCodes(body: unknown): string[] {
  const reasons = errorDetail(body, 'reasons')
  return Array.isArray(reasons) ? reasons.filter((r): r is string => typeof r === 'string') : []
}

// Resolves with the response, or null when the API could not be reached.
export async function send(path: string, init: RequestInit = {}): Promise<Response | null> {
  const result = await attempt(path, init)
  return result instanceof Response ? result : null
}
