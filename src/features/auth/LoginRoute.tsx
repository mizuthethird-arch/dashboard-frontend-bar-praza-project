import { useNavigate } from 'react-router'
import { LoginPage } from './LoginPage'

// The page does not know the router: the route tells it where a finished sign-in leads.
export function LoginRoute() {
  const navigate = useNavigate()
  return <LoginPage onSignedIn={() => navigate('/dashboard', { replace: true })} />
}
