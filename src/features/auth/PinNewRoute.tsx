import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeftIcon, AuthShell, Toast } from './LoginPage'
import { TEXT_ACTION } from './controls'
import { homeFor } from './magic-route'
import { SERVER_ERROR_MESSAGE } from './magic-link'
import { pinReasonMessage, setPin, type SetPinOutcome } from './pin-set'
import { PIN_LENGTH, PinBoxes, PinKeypad } from './pin-keys'
import { usePinKeyboard } from './pin-keyboard'
import { readSession } from './session'
import { announceAuthEvent } from './auth-sync'
import { goSignedIn } from './sign-in-transition'
import { LOGIN_ROUTE } from './routes'
import { UNAVAILABLE_MESSAGE } from './api'

const INTRO = 'Tu enlace es válido. Introduce un PIN de 4 dígitos para entrar en este dispositivo.'
const REPEAT = 'Repite tu PIN para confirmarlo.'
const MISMATCH_MESSAGE = 'Los PIN no coinciden. Empieza de nuevo.'
const RATE_MESSAGE = 'Demasiados intentos. Espera unos minutos.'

/**
 * Sets the visitor's own PIN in two entries: the first is kept in memory only until the repeat
 * is typed, and both are cleared once the answer comes back or a repeat differs.
 */
export function PinNewRoute() {
  const navigate = useNavigate()
  const [digits, setDigits] = useState('')
  const [first, setFirst] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const [reasons, setReasons] = useState<string[]>([])
  const [toast, setToast] = useState<{ id: number; message: string }>()
  const toastSeq = useRef(0)
  const inFlight = useRef(false)

  const showToast = (message: string) => setToast({ id: ++toastSeq.current, message })

  const report = (outcome: Exclude<SetPinOutcome, { ok: true }>) => {
    if (outcome.kind === 'weak') {
      return setReasons(outcome.reasons.map(pinReasonMessage))
    }
    if (outcome.kind === 'pin-session') {
      return navigate(LOGIN_ROUTE, { replace: true, state: { start: 'email' } })
    }
    if (outcome.kind === 'rate-limited') return showToast(RATE_MESSAGE)
    if (outcome.kind === 'server') return showToast(SERVER_ERROR_MESSAGE)
    showToast(UNAVAILABLE_MESSAGE)
  }

  const submit = async (pin: string) => {
    inFlight.current = true
    setPending(true)
    const outcome = await setPin(pin)
    inFlight.current = false
    setPending(false)

    if (outcome.ok) {
      showToast('PIN actualizado')
      announceAuthEvent('pin-changed')
      const session = await readSession()
      goSignedIn(navigate, homeFor(session?.staff.role ?? ''))
      return
    }
    setFirst(null)
    setDigits('')
    report(outcome)
  }

  const press = (key: string) => {
    if (pending || inFlight.current) return
    if (key === 'back') return setDigits(digits.slice(0, -1))
    const next = digits + key
    setError(undefined)
    setReasons([])
    setDigits(next)
    if (next.length < PIN_LENGTH) return
    if (first === null) {
      setFirst(next)
      setDigits('')
      return
    }
    if (next !== first) {
      setError(MISMATCH_MESSAGE)
      setFirst(null)
      setDigits('')
      return
    }
    void submit(next)
  }

  usePinKeyboard(press)

  const invalid = error !== undefined || reasons.length > 0

  return (
    <AuthShell>
      <section className="flex flex-col gap-6" aria-labelledby="pin-new-title">
        <button
          type="button"
          onClick={() => navigate(LOGIN_ROUTE, { replace: true })}
          className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
        >
          <ArrowLeftIcon />
          Volver
        </button>

        <div className="flex flex-col gap-2">
          <h1 id="pin-new-title" className="[font:var(--text-heading)]">
            Crea tu PIN
          </h1>
          <p className="[font:var(--text-body)] text-ink-muted">
            {first === null ? INTRO : REPEAT}
          </p>
        </div>

        <PinBoxes filled={digits.length} invalid={invalid} busy={pending} />

        {error ? <p className="text-center font-semibold text-vino">{error}</p> : null}
        {reasons.length > 0 ? (
          <ul className="flex flex-col gap-1 text-center font-semibold text-vino">
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}

        <PinKeypad disabled={pending} onKey={press} />
      </section>
      {toast && (
        <Toast key={toast.id} message={toast.message} onClosed={() => setToast(undefined)} />
      )}
    </AuthShell>
  )
}
