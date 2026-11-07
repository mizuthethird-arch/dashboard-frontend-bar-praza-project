import { useNavigate } from 'react-router'
import { login, type AuthOutcome } from './api'
import { LoginPage } from './LoginPage'
import { signIn } from './session'

export function LoginRoute() {
  const navigate = useNavigate()
  const finish = () => {
    signIn()
    navigate('/dashboard', { replace: true })
  }
  return <LoginPage onSignedIn={finish} />
}
