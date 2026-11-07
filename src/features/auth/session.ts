import { redirect } from 'react-router'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from './routes'

// Who signed in, as the login answered. It carries no secret: the session itself is the
// `sid` cookie the API sets (HttpOnly, so the page cannot read it).
export type StaffSession = {
  user: { id: string; email: string; displayName: string }
  staff: { id: string; venueId: string; role: string }
}

// The API's `sid` cookie is a JWT that lasts 24 hours from sign-in. The page cannot read
// it, so it counts the same 24 hours from the moment the profile is given to it.
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000

// It lives in memory only: nothing about the session is written to localStorage,
// sessionStorage or a cookie the page can read, so a planted flag cannot open a protected
// route and a reload asks for the sign-in again.
let current: { profile: StaffSession; endsAt: number } | null = null

// The live session, or null. An expired one is cleared the first time it is looked at.
function live() {
  if (current && Date.now() >= current.endsAt) current = null
  return current
}

export const isSignedIn = () => live() !== null
export const getSession = () => live()?.profile ?? null
export const sessionTimeLeftMs = () => {
  const session = live()
  return session ? session.endsAt - Date.now() : 0
}
export const signIn = (profile: StaffSession) => {
  current = { profile, endsAt: Date.now() + SESSION_TTL_MS }
}
export const signOut = () => {
  current = null
}

// Route loader for every protected route: a signed-out visitor never reaches the page.
export function requireSession() {
  if (!isSignedIn()) throw redirect(LOGIN_ROUTE)
  return null
}

// Route loader for the login page: a signed-in visitor is sent on to the dashboard.
export function redirectIfSignedIn() {
  if (isSignedIn()) throw redirect(DASHBOARD_ROUTE)
  return null
}
