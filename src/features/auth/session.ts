import { redirect } from 'react-router'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'
import { readDevice } from './device'
import { send } from '../../shared/api/http'
import { readMe, type Me } from '../../shared/api/me'
import { sessionConfirmed } from '../../shared/api/session-expired'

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
export async function readSession(): Promise<Me | null> {
  const response = await send('/me')
  if (response?.status !== 200) return null
  return (await response.json().then(readMe, () => undefined)) ?? null
}

// Route loader for every protected route. It runs on every navigation, including Back and
// Forward, so a cached page is never shown to a signed-out visitor. A visitor with no PIN yet
// is sent to set one first; /me says so with has_pin. Any other answer lets them through.
export async function requireSession(args?: { request?: Request }) {
  const response = await send('/me')
  if (response?.status !== 200) throw redirect(LOGIN_ROUTE)
  sessionConfirmed()
  const path = args?.request ? new URL(args.request.url).pathname : ''
  if (path !== PIN_NEW_ROUTE && (await hasNoPin(response))) throw redirect(PIN_NEW_ROUTE)
  return null
}

// True only when /me says the visitor has no PIN. A body that does not say is not a no.
async function hasNoPin(response: Response): Promise<boolean> {
  const me = await response.json().then(readMe, () => undefined)
  return me?.hasPin === false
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
