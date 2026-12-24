import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import {
  INVALID_CODE_MESSAGE,
  RATE_LIMIT_MESSAGE,
  UNAVAILABLE_MESSAGE,
  type SecondFactor,
} from './api'
import { announceAuthEvent, dropHeldMove } from './auth-sync'
import { AuthShell, Toast } from './AuthShell'
import { PRIMARY_BUTTON } from './controls'
import { homeFor } from './magic-route'
import { PASSKEY_FAILURES, signInWithPasskey } from './passkey'
import { LOGIN_ROUTE } from './routes'
import { loadSecondFactor, sendSecondFactor, type SecondStep } from './second-factor'
import { SecondFactorSetup } from './SecondFactorSetup'
import { SecondFactorView } from './SecondFactorView'
import { goSignedIn } from './sign-in-transition'

const MESSAGES = {
  'invalid-code': INVALID_CODE_MESSAGE,
  'rate-limited': RATE_LIMIT_MESSAGE,
  unavailable: UNAVAILABLE_MESSAGE,
}

function Verify({
  methods,
  onDone,
  onLogin,
}: {
  methods: string[]
  onDone: () => void
  onLogin: () => void
}) {
  const [pending, setPending] = useState(false)
  // Counts the refusals: each one empties the form and is a new toast.
  const [tries, setTries] = useState(0)
  const [message, setMessage] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => headingRef.current?.focus(), [])

  const refuse = (words: string) => {
    setPending(false)
    setTries((count) => count + 1)
    setMessage(words)
  }
  const submit = async (factor: SecondFactor) => {
    setPending(true)
    const outcome = await sendSecondFactor(factor)
    if (outcome.ok) onDone()
    else if (outcome.kind === 'signed-out') onLogin()
    else refuse(MESSAGES[outcome.kind])
  }
  const askPasskey = async () => {
    setPending(true)
    const outcome = await signInWithPasskey()
    if (outcome === 'done') onDone()
    else refuse(PASSKEY_FAILURES[outcome])
  }

  return (
    <>
      <SecondFactorView
        key={tries}
        headingRef={headingRef}
        retry={tries > 0}
        pending={pending}
        onSubmit={(factor) => void submit(factor)}
        onBack={onLogin}
        hasApp={methods.includes('totp')}
        onPasskey={methods.includes('passkey') ? () => void askPasskey() : undefined}
      />
      {message && (
        <Toast key={`toast-${tries}`} message={message} onClosed={() => setMessage('')} />
      )}
    </>
  )
}

/** The second step of an owner's sign-in. Every first step leads here, and only this page opens the panel. */
export function SecondFactorRoute() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const [step, setStep] = useState<SecondStep | 'loading' | 'signed-out' | 'unavailable'>('loading')

  const load = () =>
    loadSecondFactor().then((answer) => {
      if (answer.ok) setStep(answer)
      else setStep(answer.kind === 'signed-out' ? 'signed-out' : 'unavailable')
    })
  useEffect(() => {
    void load()
  }, [])

  const enter = () => {
    dropHeldMove()
    announceAuthEvent('login')
    goSignedIn(navigate, (state as { home?: string } | null)?.home ?? homeFor())
  }
  const goToLogin = () => void navigate(LOGIN_ROUTE, { replace: true })

  if (step === 'signed-out') return <Navigate to={LOGIN_ROUTE} replace />
  return (
    <AuthShell>
      {step === 'loading' ? (
        <p role="status">Cargando…</p>
      ) : step === 'unavailable' ? (
        <>
          <h1 className="[font:var(--text-heading)]">{UNAVAILABLE_MESSAGE}</h1>
          <button type="button" onClick={() => void load()} className={PRIMARY_BUTTON}>
            Volver a intentarlo
          </button>
        </>
      ) : step.step === 'setup' ? (
        <SecondFactorSetup onDone={enter} onBack={goToLogin} />
      ) : (
        <Verify methods={step.methods} onDone={enter} onLogin={goToLogin} />
      )}
    </AuthShell>
  )
}
