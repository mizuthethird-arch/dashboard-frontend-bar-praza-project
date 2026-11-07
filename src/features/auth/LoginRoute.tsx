import { useNavigate } from 'react-router'
import { LoginPage } from './LoginPage'
import { signIn } from './session'

// The page does not know the router: the route tells it where a finished sign-in leads.
export function LoginRoute() {
  const navigate = useNavigate()
  const finish = () => {
    signIn()
    navigate('/dashboard', { replace: true })
  }
  return <LoginPage onSignedIn={finish} />
}
