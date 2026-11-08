import { useCallback } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { login, type AuthOutcome } from './api'
import { LoginPage } from './LoginPage'
import { REVOKED_NOTICE } from './PinScreen'
import { DASHBOARD_ROUTE } from './routes'
import type { loginEntry } from './session'
import { useSignInElsewhere } from './useSignInElsewhere'

// The page does not know the API or the router: the route gives it the sign-in call and
// tells it where a finished sign-in leads. The session is the API's cookies, so nothing is
// kept here: the dashboard's guard asks /me before it shows anything.
async function authenticate(
  email: string,
  password: string,
  rememberDevice: boolean,
): Promise<AuthOutcome> {
  const result = await login(email, password, rememberDevice)
  return result.ok ? { ok: true } : result
}

// With a remembered device the page opens on its PIN view; a refused device falls back to the
// email form inside the same page, with the reason in the toast.
export function LoginRoute() {
  const navigate = useNavigate()
  const { device } = useLoaderData<typeof loginEntry>()
  const goTo = useCallback((path: string) => navigate(path, { replace: true }), [navigate])
  // A sign-in that finished in another tab, or a visitor's home, both leave through goTo.
  useSignInElsewhere(goTo)

  return (
    <LoginPage
      authenticate={authenticate}
      onSignedIn={(home = DASHBOARD_ROUTE) => goTo(home)}
      notice={device.kind === 'revoked' ? REVOKED_NOTICE : undefined}
      pinDevice={device.kind === 'remembered' ? device.device : undefined}
    />
  )
}
