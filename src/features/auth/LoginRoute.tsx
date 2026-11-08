import { useNavigate } from 'react-router'
import { login, type AuthOutcome } from './api'
import { LoginPage } from './LoginPage'

// The page does not know the API or the router: the route gives it the sign-in call and
// tells it where a finished sign-in leads. The session is the API's cookies, so nothing is
// kept here: the dashboard's guard asks /me before it shows anything.
async function authenticate(email: string, password: string): Promise<AuthOutcome> {
  const result = await login(email, password)
  return result.ok ? { ok: true } : result
}

export function LoginRoute() {
  const navigate = useNavigate()
  return (
    <LoginPage
      authenticate={authenticate}
      onSignedIn={() => navigate('/dashboard', { replace: true })}
    />
  )
}
