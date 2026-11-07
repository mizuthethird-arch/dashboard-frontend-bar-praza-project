import { useEffect } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { LOGIN_ROUTE } from '../features/auth/routes'
import { sessionTimeLeftMs, signOut } from '../features/auth/session'

// Wraps every protected page. When the 24-hour session runs out while the visitor is on a
// page, they are sent to sign in again and the old profile is forgotten.
export function ProtectedLayout() {
  const navigate = useNavigate()

  useEffect(() => {
    const end = () => {
      signOut()
      navigate(LOGIN_ROUTE, { replace: true })
    }
    const timer = setTimeout(end, sessionTimeLeftMs())
    return () => clearTimeout(timer)
  }, [navigate])

  return <Outlet />
}
