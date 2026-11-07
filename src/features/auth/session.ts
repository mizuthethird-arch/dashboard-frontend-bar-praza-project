import { redirect } from 'react-router'
import { LOGIN_ROUTE } from './routes'

// Who signed in, as the login answered. It carries no secret: the session itself is the
// `sid` cookie the API sets (HttpOnly, so the page cannot read it).
export type StaffSession = {
  user: { id: string; email: string; displayName: string }
  staff: { id: string; venueId: string; role: string }
}

// It lives in memory only: nothing about the session is written to localStorage,
// sessionStorage or a cookie the page can read, so a planted flag cannot open a protected
// route and a reload asks for the sign-in again.
let session: StaffSession | null = null

export const isSignedIn = () => session !== null
export const getSession = () => session
export const signIn = (profile: StaffSession) => {
  session = profile
}
export const signOut = () => {
  session = null
}

// Route loader for every protected route: a signed-out visitor never reaches the page.
export function requireSession() {
  if (!isSignedIn()) throw redirect(LOGIN_ROUTE)
  return null
}
