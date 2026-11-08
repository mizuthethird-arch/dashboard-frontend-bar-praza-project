import { useLoaderData, useNavigate } from 'react-router'
import { login, type AuthOutcome } from './api'
import { LoginPage } from './LoginPage'
import { REVOKED_NOTICE } from './PinScreen'
import type { loginEntry } from './session'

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
  const goHome = () => navigate('/dashboard', { replace: true })

  return (
    <LoginPage
      authenticate={authenticate}
      onSignedIn={goHome}
      notice={device.kind === 'revoked' ? REVOKED_NOTICE : undefined}
      pinDevice={device.kind === 'remembered' ? device.device : undefined}
    />
  )
}
