import { Outlet } from 'react-router'

// Wraps every protected page. The guard has already asked the API that the visitor is
// signed in; there is no client-side timer, because the API ends the session.
export function ProtectedLayout() {
  return <Outlet />
}
