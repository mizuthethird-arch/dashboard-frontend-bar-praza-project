import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { UNAVAILABLE_MESSAGE, type AuthOutcome } from './api'
import { GOOGLE_FAILED_MESSAGE } from './google-callback'
import { GoogleLeaving } from './GoogleScreens'
import { type RememberedDevice } from './device'
import { ForgetDeviceView } from './ForgetDeviceView'
import { PinScreen } from './PinScreen'
import {
  codeRefusalMessage,
  requestMagicLink,
  requestRefusalMessage,
  verifyMagicCode,
} from './magic-link'
import { homeFor } from './magic-route'
import { requestPasswordReset, resetRefusalMessage } from './password-reset'
import { readSession } from './session'
import { LOADING_MS, LOCK_MS } from './sign-in-timing'
import { PIN_NEW_ROUTE } from './routes'
import {
  PANEL_LEAVE_MS,
  WAITING_VIEWS,
  canAnimate,
  type CodeState,
  type Motion,
  type View,
} from './login-views-shared'
import { AccessOptions, EmailSignIn } from './EmailSignIn'
import { LoadingView, LockView } from './WaitingViews'
import { LinkSent } from './LinkSent'
import { EmailRequest, PasswordResetSent } from './PasswordResetViews'
import { MagicLinkSignIn } from './MagicLinkSignIn'
import { AuthShell, Toast } from './AuthShell'

export function LoginPage({
  authenticate,
  onSignedIn,
  googleSignIn,
  notice,
  pinDevice,
  startView,
}: {
  authenticate: (email: string, password: string, rememberDevice: boolean) => Promise<AuthOutcome>
  onSignedIn?: (home?: string) => void
  // Starts the Google sign-in. False when it cannot start, which shows the failure message.
  googleSignIn?: () => Promise<boolean>
  // Where the page opens when it has no remembered device to offer: the email form, or the reset request.
  startView?: 'email' | 'reset'
  // Shown once when the page opens, e.g. why the remembered device is no longer accepted.
  notice?: string
  // The device this browser remembers. With one, the PIN view opens first and the PIN
  // option is on; without, the options open and the PIN option stays off.
  pinDevice?: RememberedDevice
}) {
  const [view, setView] = useState<View>(startView ?? (pinDevice ? 'pin' : 'options'))
  // The API forgot or revoked the device, so the PIN is not offered again.
  const [deviceGone, setDeviceGone] = useState(false)
  // A lock the PIN view learned about stays, so coming back to the PIN starts locked.
  const [pinLock, setPinLock] = useState<{ until: Date | null } | null>(
    pinDevice?.lockedUntil ? { until: pinDevice.lockedUntil } : null,
  )
  // True from the moment a view change starts until the new view is drawn.
  const changing = useRef(false)
  const toastSeq = useRef(0)
  const [motion, setMotion] = useState<Motion>('rest')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isFirstRender = useRef(true)
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Counts sign-in attempts: an answer for an old attempt, or one that arrives after the
  // page was left, is ignored. The toast id makes a repeated refusal a new toast.
  const attempt = useRef(0)
  const [toast, setToast] = useState<{ id: number; message: string } | null>(() =>
    notice ? { id: 0, message: notice } : null,
  )
  // Every message is a new toast, so a repeated refusal plays its animation again.
  const showToast = (message: string) => setToast({ id: ++toastSeq.current, message })
  // One attempt at a time: a second press while the attempt starts does nothing. A started
  // attempt leaves the page for Google; a refused start frees the button and says so.
  const googleBusy = useRef(false)
  const [googleStarting, setGoogleStarting] = useState(false)
  const startGoogle = googleSignIn
    ? async () => {
        if (googleBusy.current) return
        googleBusy.current = true
        setGoogleStarting(true)
        if (await googleSignIn()) {
          changeView('google')
          return
        }
        googleBusy.current = false
        setGoogleStarting(false)
        showToast(GOOGLE_FAILED_MESSAGE)
      }
    : undefined

  // The magic link: the email and the remember choice are kept for Reenviar. A refusal stays
  // on the form with a toast; an answer for a form the visitor has left is dropped.
  // Empty until the first request; the code and Reenviar screens only exist after one.
  const [magic, setMagic] = useState({ email: '', rememberDevice: false })
  // The code screen: a wrong code empties the boxes (codeKey); an expired or refused code swaps
  // them for its state; a code being checked is never sent twice. The home for a finished
  // sign-in is kept here.
  const [codeKey, setCodeKey] = useState(0)
  const [codeState, setCodeState] = useState<CodeState>('open')
  const [codePending, setCodePending] = useState(false)
  const codeInFlight = useRef(false)
  const landing = useRef<string>(undefined)
  // True when the code on screen was asked for by "¿Olvidaste tu PIN?": the visitor then sets a PIN.
  const pinIntent = useRef(false)

  const requestLink = async (email: string, rememberDevice: boolean) => {
    pinIntent.current = false
    setMagic({ email, rememberDevice })
    setCodeState('open')
    const id = ++attempt.current
    const outcome = await requestMagicLink(email, rememberDevice)
    if (id !== attempt.current) return
    if (!outcome.ok) return showToast(requestRefusalMessage(outcome.kind))
    changeView('sent')
  }

  // Asks for a link and a code to the same email again. The boxes start empty, and a code sent
  // before this point no longer counts.
  const resendLink = async () => {
    const id = ++attempt.current
    const outcome = await requestMagicLink(magic.email, magic.rememberDevice)
    if (!outcome.ok) return showToast(requestRefusalMessage(outcome.kind))
    if (id !== attempt.current) return
    setCodeKey((key) => key + 1)
    setCodeState('open')
  }

  // Signs in with the six digits. A good code sends the visitor on like the other sign-ins; a
  // wrong one counts down the attempts; the last one, or an expired code, ends the code.
  const submitCode = async (code: string) => {
    if (codeInFlight.current) return
    codeInFlight.current = true
    setCodePending(true)
    const id = ++attempt.current
    const outcome = await verifyMagicCode(magic.email, code)
    codeInFlight.current = false
    setCodePending(false)
    if (id !== attempt.current) return
    if (outcome.ok) {
      landing.current = pinIntent.current ? PIN_NEW_ROUTE : homeFor()
      setToast(null)
      return changeView('lock')
    }
    if (outcome.kind === 'invalid-code') {
      if (outcome.attemptsLeft <= 0) return setCodeState('expired')
      setCodeKey((key) => key + 1)
      const left = outcome.attemptsLeft
      return showToast(
        left === 1
          ? 'Código incorrecto. Te queda 1 intento.'
          : `Código incorrecto. Te quedan ${left} intentos.`,
      )
    }
    if (outcome.kind === 'expired') return setCodeState('expired')
    if (outcome.kind === 'no-access') return setCodeState('no-access')
    if (outcome.kind === 'network') {
      // The request may have gone through: /me says whether the sign-in took.
      const session = await readSession()
      if (session) {
        landing.current = pinIntent.current ? PIN_NEW_ROUTE : homeFor()
        return changeView('lock')
      }
      return showToast(UNAVAILABLE_MESSAGE)
    }
    showToast(codeRefusalMessage(outcome.kind))
  }

  // The forgot-password request. A second press while it is on its way sends nothing.
  const [resetPending, setResetPending] = useState(false)
  const resetInFlight = useRef(false)
  // The forgot-PIN request: the same code and link as the magic sign-in, marked to set a PIN.
  const requestPinLink = async (email: string) => {
    if (resetInFlight.current) return
    resetInFlight.current = true
    setResetPending(true)
    setMagic({ email, rememberDevice: false })
    setCodeState('open')
    const outcome = await requestMagicLink(email, false)
    resetInFlight.current = false
    setResetPending(false)
    if (!outcome.ok) return showToast(requestRefusalMessage(outcome.kind))
    pinIntent.current = true
    changeView('sent')
  }
  const resetEmail = useRef('')
  const requestReset = async (email: string) => {
    if (resetInFlight.current) return
    resetInFlight.current = true
    setResetPending(true)
    resetEmail.current = email
    const outcome = await requestPasswordReset(email)
    resetInFlight.current = false
    setResetPending(false)
    if (!outcome.ok) return showToast(resetRefusalMessage(outcome.kind))
    changeView('reset-sent')
  }
  const resendReset = async () => {
    const outcome = await requestPasswordReset(resetEmail.current)
    if (!outcome.ok) showToast(resetRefusalMessage(outcome.kind))
  }

  useEffect(
    () => () => {
      clearTimeout(leaveTimer.current)
      attempt.current += 1
    },
    [],
  )

  // The current panel leaves to the right, then the next one arrives from the right.
  const changeView = (next: View) => {
    // A second request while a view is leaving is dropped, even from a callback that was
    // made before the first request: the ref, not the render's motion, says so.
    if (changing.current) return false
    if (!canAnimate()) {
      setView(next)
      return true
    }
    changing.current = true
    setMotion('leave')
    leaveTimer.current = setTimeout(() => {
      changing.current = false
      setView(next)
      setMotion('enter')
    }, PANEL_LEAVE_MS)
    return true
  }

  // Effect events always see the latest changeView and onSignedIn without
  // restarting the timers below.
  const advanceTo = useEffectEvent((next: View) => changeView(next))
  const finishSignIn = useEffectEvent(() => onSignedIn?.(landing.current))

  // A PIN the API accepted plays the same sequence as an email sign-in: the panel moves to
  // the lock, then the spinner, and only then is the visitor sent on.
  const pinAccepted = () => {
    setToast(null)
    changeView('lock')
  }

  // Resolves with the API's answer. Acceptance begins the sequence; a refusal stays on the
  // form: no view swap, only a toast.
  const startSignIn = async (
    email: string,
    password: string,
    rememberDevice: boolean,
  ): Promise<AuthOutcome> => {
    const id = ++attempt.current
    const outcome = await authenticate(email, password, rememberDevice).catch((): AuthOutcome => ({
      ok: false,
      message: UNAVAILABLE_MESSAGE,
    }))
    if (id !== attempt.current) return { ok: true }
    if (!outcome.ok) showToast(outcome.message)
    else {
      setToast(null)
      changeView('lock')
    }
    return outcome
  }

  // Leaving the form while it waits drops the answer that is still on its way.
  const leaveForm = (next: View) => {
    attempt.current += 1
    changeView(next)
  }

  // The sign-in sequence once the API has accepted: lock, then spinner, then the visitor
  // is sent on.
  useEffect(() => {
    if (view === 'lock') {
      const timer = setTimeout(() => advanceTo('loading'), LOCK_MS)
      return () => clearTimeout(timer)
    }
    if (view === 'loading') {
      const timer = setTimeout(finishSignIn, LOADING_MS)
      return () => clearTimeout(timer)
    }
  }, [view])

  // A view change replaces the whole panel, so keyboard and screen-reader users are
  // sent to the new heading instead of being left on a control that no longer exists.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [view])

  return (
    <AuthShell hideToggle={WAITING_VIEWS.includes(view)}>
      <div data-panel={view} data-motion={motion} className="flex flex-col gap-6">
        {view === 'options' && (
          <AccessOptions
            headingRef={headingRef}
            onEmail={() => changeView('email')}
            onGoogle={startGoogle}
            googleBusy={googleStarting}
            onPin={pinDevice && !deviceGone ? () => changeView('pin') : undefined}
          />
        )}
        {view === 'google' && <GoogleLeaving headingRef={headingRef} />}
        {view === 'pin' && pinDevice && (
          <PinScreen
            headingRef={headingRef}
            device={pinDevice}
            initialLock={pinLock}
            onLocked={(until) => setPinLock({ until })}
            onSignedIn={pinAccepted}
            onEmail={(message) => {
              // A view change that is dropped leaves the PIN view as it was, so no toast.
              const accepted = changeView('email')
              if (accepted && message) showToast(message)
              return accepted
            }}
            onDeviceGone={() => setDeviceGone(true)}
            onNotify={showToast}
            onForget={() => changeView('forget')}
            onForgotPin={() => changeView('forgot-pin')}
          />
        )}
        {view === 'forget' && pinDevice && (
          <ForgetDeviceView
            headingRef={headingRef}
            onCancel={() => changeView('pin')}
            onNotify={showToast}
            onForgotten={() => {
              // The device is gone for good: the PIN is not offered again, and the email form opens.
              setDeviceGone(true)
              changeView('email')
            }}
          />
        )}
        {view === 'email' && (
          <EmailSignIn
            headingRef={headingRef}
            onBack={() => leaveForm('options')}
            onMagicLink={() => leaveForm('magic')}
            onForgot={() => changeView('reset')}
            onSignIn={startSignIn}
          />
        )}
        {view === 'forgot-pin' && (
          <EmailRequest
            headingRef={headingRef}
            title="Restablecer PIN"
            body="Escribe tu correo del equipo y te enviaremos un enlace para crear un PIN nuevo."
            submitLabel="Enviar enlace"
            onBack={() => leaveForm('pin')}
            onRequest={requestPinLink}
            pending={resetPending}
          />
        )}
        {view === 'reset' && (
          <EmailRequest
            headingRef={headingRef}
            title="Restablecer contraseña"
            body="Escribe tu correo del equipo y te enviaremos un enlace para crear una contraseña nueva."
            submitLabel="Enviar enlace"
            onBack={() => leaveForm('email')}
            onRequest={requestReset}
            pending={resetPending}
          />
        )}
        {view === 'reset-sent' && (
          <PasswordResetSent
            headingRef={headingRef}
            onBack={() => changeView('email')}
            onResend={resendReset}
          />
        )}
        {view === 'magic' && (
          <MagicLinkSignIn
            headingRef={headingRef}
            onBack={() => leaveForm('email')}
            onRequest={requestLink}
          />
        )}
        {view === 'lock' && <LockView headingRef={headingRef} />}
        {view === 'loading' && <LoadingView headingRef={headingRef} />}
        {view === 'sent' && (
          <LinkSent
            headingRef={headingRef}
            onBack={() => changeView('magic')}
            onResend={resendLink}
            onPassword={() => changeView('email')}
            onCode={submitCode}
            codePending={codePending}
            codeKey={codeKey}
            codeState={codeState}
            onNewCode={resendLink}
            onStart={() => changeView('options')}
          />
        )}
      </div>
      {toast && <Toast key={toast.id} message={toast.message} onClosed={() => setToast(null)} />}
    </AuthShell>
  )
}
