// The one place the staff app calls /api/v1/staff/auth. Every call sends the visitor's
// cookies. The page never reads a token: the access, refresh and device cookies are
// HttpOnly, so JavaScript cannot see them, and only the CSRF cookie is readable.
export const AUTH_PATH = '/api/v1/staff/auth'
const CSRF_COOKIE = 'bp_csrf'
const CSRF_HEADER = 'X-CSRF-Token'
const TIMEOUT_MS = 10_000

export function csrfToken(): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : ''
}

// Resolves with the response, or null when the API could not be reached.
export async function send(path: string, init: RequestInit = {}): Promise<Response | null> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (method !== 'GET') headers[CSRF_HEADER] = csrfToken()
  try {
    return await fetch(`${AUTH_PATH}${path}`, {
      ...init,
      credentials: 'include',
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return null
  }
}
