import { useCallback } from 'react'
import { useLocation, useLoaderData, useNavigate } from 'react-router'
import { announceAuthEvent, dropHeldMove } from './auth-sync'
import { goSignedIn } from './sign-in-transition'
import { login, type AuthOutcome, type SecondFactor } from './api'
import { LoginPage } from './LoginPage'
import { REVOKED_NOTICE } from './PinScreen'
import { googleSettings } from './google-config'
import { goToGoogle } from './google-sign-in'
import { NO_ACCESS_MESSAGE } from './magic-link'
import { DASHBOARD_ROUTE, SECOND_FACTOR_ROUTE } from './routes'
import type { loginEntry } from './session'
import { useSignInElsewhere } from './useSignInElsewhere'

// The page does not know the API or the router: the route gives it the sign-in call and
// tells it where a finished sign-in leads. The session is the API's cookies, so nothing is
// kept here: the dashboard's guard asks /me before it shows anything.
async function authenticate(
  email: string,
  password: string,
  rememberDevice: boolean,
  factor?: SecondFactor,
): Promise<AuthOutcome> {
  const result = await login(email, password, rememberDevice, factor)
  return result.ok ? { ok: true } : result
}

// What the page was sent here for. A finished password reset leaves its sessions closed, so the
// remembered device is not offered: the email form opens, as a fresh sign-in needs.
type Arrival = { passwordReset?: boolean; start?: 'reset' | 'email'; noAccess?: boolean }

function leaveFor(url: string) {
  window.location.assign(url)
}

// With a remembered device the page opens on its PIN view; a refused device falls back to the
// email form inside the same page, with the reason in the toast.
export function LoginRoute() {
  const navigate = useNavigate()
  const location = useLocation()
  const { device } = useLoaderData<typeof loginEntry>()
  const arrival = (location.state ?? {}) as Arrival
  const goTo = useCallback((path: string) => goSignedIn(navigate, path), [navigate])
  // A sign-in that finished in another tab, or a visitor's home, both leave through goTo.
  useSignInElsewhere(goTo)
  const google = googleSettings()

  return (
    <LoginPage
      key={device.kind}
      authenticate={authenticate}
      googleSignIn={google ? () => goToGoogle(google, window.location.origin, leaveFor) : undefined}
      onSignedIn={(home = DASHBOARD_ROUTE) => {
        dropHeldMove()
        announceAuthEvent('login')
        goTo(home)
      }}
      onSecondStep={(home) => navigate(SECOND_FACTOR_ROUTE, { replace: true, state: { home } })}
      notice={
        arrival.noAccess
          ? NO_ACCESS_MESSAGE
          : device.kind === 'revoked'
            ? REVOKED_NOTICE
            : undefined
      }
      pinDevice={!arrival.passwordReset && device.kind === 'remembered' ? device.device : undefined}
      startView={arrival.start ?? (arrival.passwordReset ? 'email' : undefined)}
    />
  )
}
