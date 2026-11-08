import { useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { login, type AuthOutcome } from './api'
import { AuthShell, LoginPage } from './LoginPage'
import { PinScreen, REVOKED_NOTICE } from './PinScreen'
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

// With a remembered device the PIN screen comes first; "No soy yo" or a refused device falls
// back to the email form, with a notice when the device was refused.
export function LoginRoute() {
  const navigate = useNavigate()
  const { device } = useLoaderData<typeof loginEntry>()
  // showPin: the PIN screen is open. It opens first when a device is remembered, and again
  // from the options view. useEmail: the email form is open, whatever the device says.
  const [showPin, setShowPin] = useState(device.kind === 'remembered')
  const [useEmail, setUseEmail] = useState(false)
  const [notice, setNotice] = useState<string>()
  // The device was forgotten or revoked during this visit, so the PIN is no longer offered.
  const [deviceGone, setDeviceGone] = useState(false)
  const goHome = () => navigate('/dashboard', { replace: true })

  if (device.kind === 'remembered' && showPin && !useEmail) {
    return (
      <AuthShell>
        <PinScreen
          device={device.device}
          onSignedIn={goHome}
          onDeviceGone={() => setDeviceGone(true)}
          onEmail={(message) => {
            setNotice(message)
            setUseEmail(true)
          }}
        />
      </AuthShell>
    )
  }

  return (
    <LoginPage
      authenticate={authenticate}
      onSignedIn={goHome}
      notice={notice ?? (device.kind === 'revoked' ? REVOKED_NOTICE : undefined)}
      pinAvailable={device.kind === 'remembered' && !deviceGone}
      onPin={() => {
        setNotice(undefined)
        setUseEmail(false)
        setShowPin(true)
      }}
    />
  )
}
