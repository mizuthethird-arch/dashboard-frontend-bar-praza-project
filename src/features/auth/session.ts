import { redirect } from 'react-router'

// Whether the visitor has signed in. It lives in memory only: nothing about the session
// is written to localStorage, sessionStorage or a cookie the page can read, so a planted
// flag cannot open a protected route and a reload asks for the sign-in again.
let signedIn = false

export const isSignedIn = () => signedIn
export const signIn = () => {
  signedIn = true
}
export const signOut = () => {
  signedIn = false
}

// Route loader for every protected route: a signed-out visitor never reaches the page.
export function requireSession() {
  if (!isSignedIn()) throw redirect('/auth/login')
  return null
}
