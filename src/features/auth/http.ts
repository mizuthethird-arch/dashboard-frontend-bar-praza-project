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

// One refresh at a time: concurrent 401s wait for the same refresh.
let renewing: Promise<boolean> | null = null

export function refreshOnce(): Promise<boolean> {
  renewing ??= send('/refresh', { method: 'POST' })
    .then((response) => response?.status === 204)
    .finally(() => {
      renewing = null
    })
  return renewing
}

// A 401 gets one refresh and one retry, never more. The device endpoints opt out: a 401
// there means the device is revoked, not that the session expired.
export async function staffCall(
  path: string,
  init: RequestInit = {},
  { refresh = true }: { refresh?: boolean } = {},
): Promise<Response | null> {
  const first = await send(path, init)
  if (!refresh || first?.status !== 401) return first
  if (!(await refreshOnce())) return first
  return send(path, init)
}
