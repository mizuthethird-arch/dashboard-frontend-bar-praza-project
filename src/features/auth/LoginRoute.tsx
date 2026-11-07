import { useNavigate } from 'react-router'
import { login, type AuthOutcome } from './api'
import { LoginPage } from './LoginPage'
import { signIn } from './session'

// The page does not know the API or the router: the route gives it the sign-in call and
// tells it where a finished sign-in leads. The profile goes to the session, never to the page.
async function authenticate(email: string, password: string): Promise<AuthOutcome> {
  const result = await login(email, password)
  if (!result.ok) return result
  signIn(result.session)
  return { ok: true }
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
