import { useEffect, useRef, useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { UNAVAILABLE_MESSAGE } from './api'
import { announceAuthEvent } from './auth-sync'
import { AuthShell, Toast } from './LoginPage'
import { ClosedStep, PasswordStep, PinStep, SuccessStep, type ClosedScreen } from './InviteViews'
import { PASSWORD_LENGTH_MESSAGE, passwordReasonMessage } from './invite-messages'
import {
  acceptInvite,
  isInviteToken,
  isInvitePasswordLength,
  type AcceptOutcome,
} from './invite-accept'
import { PIN_LENGTH } from './pin-keys'
import { usePinKeyboard } from './pin-keyboard'
import { pinReasonMessage } from './pin-set'
import { RATE_LIMIT_LINK_MESSAGE, SERVER_ERROR_MESSAGE } from './magic-link'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from './routes'
import { goSignedIn } from './sign-in-transition'

// How long the success screen stays before the visitor is sent to the dashboard.
export const INVITE_SUCCESS_MS = 2500

type Screen = 'password' | 'pin' | 'success' | ClosedScreen

// A refused PIN or a failed connection is retried with the same password; every other outcome ends
// the use of it.
function keepsPassword(outcome: AcceptOutcome): boolean {
  if (outcome.ok) return false
  if (outcome.kind === 'weak') return outcome.field === 'pin'
  return outcome.kind === 'rate-limited' || outcome.kind === 'network' || outcome.kind === 'server'
}

// Accepts a staff invitation from its link. The token comes from the fragment (cleaned by the loader)
// and is kept in memory only. The password waits in memory for the PIN step; it is dropped as soon as
// the visitor leaves the flow, and a PIN refusal keeps it so the PIN can be retried.
export function InviteRoute() {
  const { token } = useLoaderData<{ token: string | null }>()
  const linkToken = token ?? ''
  const navigate = useNavigate()
  const [screen, setScreen] = useState<Screen>(isInviteToken(linkToken) ? 'password' : 'invalid')
  const [displayName, setDisplayName] = useState('')
  const [passwordError, setPasswordError] = useState<string>()
  const [passwordReasons, setPasswordReasons] = useState<string[]>([])
  const [digits, setDigits] = useState('')
  const [pinReasons, setPinReasons] = useState<string[]>([])
  const [pending, setPending] = useState(false)
  const [toast, setToast] = useState<{ id: number; message: string }>()
  const toastSeq = useRef(0)
  const inFlight = useRef(false)
  const password = useRef('')
  const headingRef = useRef<HTMLHeadingElement>(null)

  const showToast = (message: string) => setToast({ id: ++toastSeq.current, message })

  // The session is set by the API's cookies; the dashboard guard reads it from there.
  useEffect(() => {
    if (screen !== 'success') return
    const timer = setTimeout(() => goSignedIn(navigate, DASHBOARD_ROUTE), INVITE_SUCCESS_MS)
    return () => clearTimeout(timer)
  }, [screen, navigate])

  useEffect(() => {
    headingRef.current?.focus()
  }, [screen])

  const submitPassword = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = String(new FormData(event.currentTarget).get('password'))
    setPasswordReasons([])
    if (!isInvitePasswordLength(value)) return setPasswordError(PASSWORD_LENGTH_MESSAGE)
    setPasswordError(undefined)
    password.current = value
    setScreen('pin')
  }

  const finish = (outcome: AcceptOutcome) => {
    if (outcome.ok) {
      announceAuthEvent('login')
      setDisplayName(outcome.session.user.displayName)
      return setScreen('success')
    }
    if (outcome.kind === 'weak' && outcome.field === 'pin') {
      return setPinReasons(outcome.reasons.map(pinReasonMessage))
    }
    if (outcome.kind === 'rate-limited') return showToast(RATE_LIMIT_LINK_MESSAGE)
    if (outcome.kind === 'network') return showToast(UNAVAILABLE_MESSAGE)
    if (outcome.kind === 'server') return showToast(SERVER_ERROR_MESSAGE)
    if (outcome.kind === 'weak') {
      setPasswordReasons(outcome.reasons.map(passwordReasonMessage))
      return setScreen('password')
    }
    if (outcome.kind === 'expired') return setScreen('expired')
    if (outcome.kind === 'no-access') return setScreen('no-access')
    setScreen('invalid')
  }

  const submitPin = async (pin: string) => {
    inFlight.current = true
    setPending(true)
    const outcome = await acceptInvite({ token: linkToken, password: password.current, pin })
    inFlight.current = false
    setPending(false)
    setDigits('')
    if (!keepsPassword(outcome)) password.current = ''
    finish(outcome)
  }

  const press = (key: string) => {
    if (pending || inFlight.current) return
    if (key === 'back') return setDigits(digits.slice(0, -1))
    const next = digits + key
    setPinReasons([])
    setDigits(next)
    if (next.length === PIN_LENGTH) void submitPin(next)
  }

  usePinKeyboard(press, screen === 'pin')

  return (
    <AuthShell>
      <section className="flex flex-col gap-6">
        {screen === 'password' && (
          <PasswordStep
            headingRef={headingRef}
            error={passwordError}
            reasons={passwordReasons}
            onSubmit={submitPassword}
            onEdit={() => {
              setPasswordError(undefined)
              setPasswordReasons([])
            }}
          />
        )}
        {screen === 'pin' && (
          <PinStep
            headingRef={headingRef}
            filled={digits.length}
            reasons={pinReasons}
            pending={pending}
            onKey={press}
          />
        )}
        {screen === 'success' && (
          <SuccessStep
            headingRef={headingRef}
            name={displayName}
            onEnter={() => goSignedIn(navigate, DASHBOARD_ROUTE)}
          />
        )}
        {(screen === 'expired' || screen === 'invalid' || screen === 'no-access') && (
          <ClosedStep
            headingRef={headingRef}
            screen={screen}
            onBack={() => navigate(LOGIN_ROUTE, { replace: true })}
          />
        )}
      </section>
      {toast && (
        <Toast key={toast.id} message={toast.message} onClosed={() => setToast(undefined)} />
      )}
    </AuthShell>
  )
}
