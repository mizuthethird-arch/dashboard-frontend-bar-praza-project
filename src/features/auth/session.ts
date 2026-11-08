import { redirect } from 'react-router'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from './routes'

// The staff session is the httpOnly cookies the API sets. The page cannot read them, so it
// asks the API: GET /me is the only source of truth for whether the visitor is signed in.
// Nothing about the session is kept in JavaScript memory, localStorage or sessionStorage.
const AUTH_PATH = '/api/v1/staff/auth'
const CSRF_COOKIE = 'bp_csrf'
const CSRF_HEADER = 'X-CSRF-Token'
const TIMEOUT_MS = 10_000

// The double-submit token the API sets next to the cookies. Read here only to send it back
// on the calls that change state (refresh, logout).
function csrfToken(): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : ''
}

// Resolves with the response, or null when the API could not be reached: an unreachable
// API counts as signed out, so a visitor is never let in on a guess.
async function call(path: string, init: RequestInit = {}): Promise<Response | null> {
  try {
    return await fetch(`${AUTH_PATH}${path}`, {
      ...init,
      credentials: 'include',
      headers: { Accept: 'application/json', ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return null
  }
}

// 200 means signed in; 0 means the API could not be reached.
async function meStatus(): Promise<number> {
  return (await call('/me'))?.status ?? 0
}

// 204 means the session was renewed from the refresh cookie.
async function refreshed(): Promise<boolean> {
  const response = await call('/refresh', {
    method: 'POST',
    headers: { [CSRF_HEADER]: csrfToken() },
  })
  return response?.status === 204
}

// Signed in when /me answers 200. When it answers 401 the session gets one refresh, then
// /me is asked again. Anything else is signed out.
export async function isSignedIn(): Promise<boolean> {
  const first = await meStatus()
  if (first === 200) return true
  if (first !== 401) return false
  if (!(await refreshed())) return false
  return (await meStatus()) === 200
}

// Route loader for every protected route. It runs on every navigation, including Back and
// Forward, so a cached page is never shown to a signed-out visitor.
export async function requireSession() {
  if (!(await isSignedIn())) throw redirect(LOGIN_ROUTE)
  return null
}

// Route loader for the login page: a signed-in visitor is sent on to the dashboard.
export async function redirectIfSignedIn() {
  if (await isSignedIn()) throw redirect(DASHBOARD_ROUTE)
  return null
}

// Ends the session on the API, which clears its cookies. The caller then leaves the
// protected page with replace, so it is not in the history.
export async function endSession(): Promise<void> {
  await call('/logout', { method: 'POST', headers: { [CSRF_HEADER]: csrfToken() } })
}
