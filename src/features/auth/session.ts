import { redirect } from 'react-router'
import { LOGIN_ROUTE } from './routes'

// The signed-in visitor's JWT. It lives in memory only: nothing about the session is
// written to localStorage, sessionStorage or a cookie the page can read, so a planted
// flag cannot open a protected route and a reload asks for the sign-in again. (The
// device cookie is set by the API and is not readable from the page.)
let token: string | null = null

export const isSignedIn = () => token !== null
export const getToken = () => token
export const signIn = (jwt: string) => {
  token = jwt || null
}
export const signOut = () => {
  token = null
}

// Route loader for every protected route: a signed-out visitor never reaches the page.
export function requireSession() {
  if (!isSignedIn()) throw redirect(LOGIN_ROUTE)
  return null
}
