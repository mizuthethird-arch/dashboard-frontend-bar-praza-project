import { useEffect, useRef, useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { announceAuthEvent } from './auth-sync'
import { AuthShell, Toast } from './LoginPage'
import {
  ClosedStep,
  ExpiredStep,
  LoadingStep,
  NameStep,
  PasswordStep,
  PinStep,
  SuccessStep,
  UnavailableStep,
  type ClosedScreen,
} from './InviteViews'
import { NAME_LENGTH_MESSAGE, PASSWORD_LENGTH_MESSAGE } from './invite-messages'
import {
  acceptInvite,
  isInviteDisplayName,
  isInvitePasswordLength,
  isInviteToken,
  type AcceptOutcome,
} from './invite-accept'
import { loadInviteDetails, type InviteDetails } from './invite-details'
import { detailsLanding, keepsPassword, landingFor } from './invite-flow'
import { PIN_LENGTH } from './pin-keys'
import { usePinKeyboard } from './pin-keyboard'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from './routes'
import { goSignedIn } from './sign-in-transition'

/** How long the success screen stays before the visitor is sent to the dashboard. */
export const INVITE_SUCCESS_MS = 2500

type Screen =
  'loading' | 'name' | 'password' | 'pin' | 'success' | 'expired' | 'unavailable' | ClosedScreen

/** Accepts a staff invitation from its link. The token, password and PIN are kept in memory only. */
export function InviteRoute() {
  const { token } = useLoaderData<{ token: string | null }>()
  const linkToken = token ?? ''
  const navigate = useNavigate()
  const [screen, setScreen] = useState<Screen>(isInviteToken(linkToken) ? 'loading' : 'invalid')
  const [loadRound, setLoadRound] = useState(0)
  const [details, setDetails] = useState<InviteDetails>()
  const [loadMessage, setLoadMessage] = useState('')
  const [visitorName, setVisitorName] = useState('')
  const [nameError, setNameError] = useState<string>()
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

  useEffect(() => {
    if (!isInviteToken(linkToken)) return
    void loadInviteDetails(linkToken).then((outcome) => {
      const landing = detailsLanding(outcome)
      switch (landing.to) {
        case 'name':
          setDetails(landing.details)
          return setScreen('name')
        case 'expired':
          setDetails(landing.details)
          return setScreen('expired')
        case 'closed':
          return setScreen(landing.screen)
        case 'unavailable':
          setLoadMessage(landing.message)
          return setScreen('unavailable')
      }
    })
  }, [linkToken, loadRound])

  useEffect(() => {
    if (screen !== 'success') return
    const timer = setTimeout(() => goSignedIn(navigate, DASHBOARD_ROUTE), INVITE_SUCCESS_MS)
    return () => clearTimeout(timer)
  }, [screen, navigate])

  useEffect(() => {
    headingRef.current?.focus()
  }, [screen])

  useEffect(
    () => () => {
      password.current = ''
    },
    [],
  )

  const retryDetails = () => {
    setScreen('loading')
    setLoadRound((round) => round + 1)
  }

  const submitName = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const typed = String(new FormData(event.currentTarget).get('name')).trim()
    if (!isInviteDisplayName(typed)) return setNameError(NAME_LENGTH_MESSAGE)
    setNameError(undefined)
    setVisitorName(typed)
    setScreen('password')
  }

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
    const landing = landingFor(outcome)
    switch (landing.to) {
      case 'success':
        announceAuthEvent('login')
        setDisplayName(landing.displayName)
        return setScreen('success')
      case 'pin':
        return setPinReasons(landing.reasons)
      case 'password':
        setPasswordReasons(landing.reasons)
        return setScreen('password')
      case 'closed':
        return setScreen(landing.screen)
      case 'pin-toast':
        return showToast(landing.message)
    }
  }

  const submitPin = async (pin: string) => {
    inFlight.current = true
    setPending(true)
    const outcome = await acceptInvite({
      token: linkToken,
      password: password.current,
      pin,
      displayName: visitorName,
    })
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

  const backToSignIn = () => navigate(LOGIN_ROUTE, { replace: true })

  return (
    <AuthShell>
      <section className="flex flex-col gap-6">
        {screen === 'loading' && <LoadingStep />}
        {screen === 'name' && details && (
          <NameStep
            headingRef={headingRef}
            details={details}
            error={nameError}
            onSubmit={submitName}
            onEdit={() => setNameError(undefined)}
          />
        )}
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
        {screen === 'expired' && details && (
          <ExpiredStep headingRef={headingRef} details={details} />
        )}
        {screen === 'unavailable' && (
          <UnavailableStep
            headingRef={headingRef}
            message={loadMessage}
            onRetry={retryDetails}
            onBack={backToSignIn}
          />
        )}
        {(screen === 'invalid' || screen === 'no-access') && (
          <ClosedStep headingRef={headingRef} screen={screen} onBack={backToSignIn} />
        )}
      </section>
      {toast && (
        <Toast key={toast.id} message={toast.message} onClosed={() => setToast(undefined)} />
      )}
    </AuthShell>
  )
}
