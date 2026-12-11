import { redirect } from 'react-router'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'
import { readDevice } from './device'
import { send } from '../../shared/api/http'
import { toSession, type StaffSession } from './api'

// The staff session is the httpOnly cookies the API sets. The page cannot read them, so it
// asks the API: GET /me is the only source of truth for whether the visitor is signed in.
// Nothing about the session is kept in JavaScript memory, localStorage or sessionStorage.

// Signed in only when /me answers 200. Any other answer is signed out. There is no refresh
// here: a remembered device cookie must never open a session, so the API is not asked to
// renew one.
export async function isSignedIn(): Promise<boolean> {
  return (await send('/me'))?.status === 200
}

// The visitor's profile when /me says they are signed in, or null. Used where the role decides
// where the visitor goes next.
export async function readSession(): Promise<StaffSession | null> {
  const response = await send('/me')
  if (response?.status !== 200) return null
  try {
    return toSession(await response.json()) ?? null
  } catch {
    return null
  }
}

// Route loader for every protected route. It runs on every navigation, including Back and
// Forward, so a cached page is never shown to a signed-out visitor. A visitor with no PIN yet
// is sent to set one first; /me says so with has_pin. It answers with the permissions /me lists,
// or none when the list is missing or not text, so a page guard fails closed.
export async function requireSession(args?: { request?: Request }) {
  const response = await send('/me')
  if (response?.status !== 200) throw redirect(LOGIN_ROUTE)
  const body = await readBody(response)
  const path = args?.request ? new URL(args.request.url).pathname : ''
  if (path !== PIN_NEW_ROUTE && body.has_pin === false) throw redirect(PIN_NEW_ROUTE)
  return { permissions: permissionsOf(body.permissions) }
}

async function readBody(response: Response): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await response.json()
    return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function permissionsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((key): key is string => typeof key === 'string')
}

// Route loader for the login page: a signed-in visitor is sent on to the dashboard.
export async function redirectIfSignedIn() {
  if (await isSignedIn()) throw redirect(DASHBOARD_ROUTE)
  return null
}

// What the login page needs at boot: whether a device is remembered for the PIN. The device
// endpoint is no-store and is never cached.
export async function loginEntry() {
  await redirectIfSignedIn()
  return { device: await readDevice() }
}

// Ends the session on the API, which clears its cookies. A 401 means there is no session left,
// which is what the caller wants. The caller then leaves the protected page with replace, so it is
// not in the history.
export async function endSession(): Promise<boolean> {
  const response = await send('/logout', { method: 'POST' })
  return response !== null && (response.ok || response.status === 401)
}
