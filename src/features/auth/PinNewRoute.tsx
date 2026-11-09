import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { AuthShell, Toast } from './LoginPage'
import { PRIMARY_BUTTON } from './controls'
import { homeFor } from './magic-route'
import { goSignedIn } from './sign-in-transition'
import { SERVER_ERROR_MESSAGE } from './magic-link'
import { setPin, type SetPinOutcome } from './pin-set'
import { readSession } from './session'
import { LOGIN_ROUTE } from './routes'
import { UNAVAILABLE_MESSAGE } from './api'

const PIN_LENGTH = 4
const RATE_MESSAGE = 'Demasiados intentos. Espera unos minutos.'
const LENGTH_MESSAGE = `El PIN debe tener ${PIN_LENGTH} dígitos.`
const MISMATCH_MESSAGE = 'Los PIN no coinciden.'
const GENERIC_REASON = 'El PIN no es válido.'

// Each reason code the API gives for a weak PIN has a fixed sentence. Unknown codes get the
// generic one, never the server's own text.
const REASON_MESSAGES: Record<string, string> = {
  sequential: 'Evita los números seguidos.',
  repeated: 'Evita repetir el mismo número.',
  common: 'Ese PIN es demasiado común.',
}

// Sets the visitor's own PIN. The PIN is kept only in the two fields until the answer comes
// back; the fields are cleared when the request is refused for a weak PIN.
export function PinNewRoute() {
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const [reasons, setReasons] = useState<string[]>([])
  const [toast, setToast] = useState<{ id: number; message: string }>()
  const toastSeq = useRef(0)
  const inFlight = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)

  const showToast = (message: string) => setToast({ id: ++toastSeq.current, message })

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (inFlight.current) return
    const form = event.currentTarget
    const pin = (form.elements.namedItem('pin') as HTMLInputElement).value
    const repeat = (form.elements.namedItem('repeat') as HTMLInputElement).value

    setError(undefined)
    setReasons([])
    if (!/^\d{4}$/.test(pin)) return setError(LENGTH_MESSAGE)
    if (pin !== repeat) return setError(MISMATCH_MESSAGE)

    inFlight.current = true
    setPending(true)
    const outcome = await setPin(pin)
    inFlight.current = false
    setPending(false)

    if (outcome.ok) {
      showToast('PIN actualizado')
      const session = await readSession()
      goSignedIn(navigate, homeFor(session?.staff.role ?? ''))
      return
    }
    report(outcome)
    if (outcome.kind === 'weak') form.reset()
  }

  const report = (outcome: Exclude<SetPinOutcome, { ok: true }>) => {
    if (outcome.kind === 'weak') {
      return setReasons(outcome.reasons.map((code) => REASON_MESSAGES[code] ?? GENERIC_REASON))
    }
    if (outcome.kind === 'pin-session') {
      return navigate(LOGIN_ROUTE, { replace: true, state: { start: 'email' } })
    }
    if (outcome.kind === 'rate-limited') return showToast(RATE_MESSAGE)
    if (outcome.kind === 'server') return showToast(SERVER_ERROR_MESSAGE)
    showToast(UNAVAILABLE_MESSAGE)
  }

  return (
    <AuthShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="[font:var(--text-heading)]">Crear PIN</h1>
          <p className="[font:var(--text-body)] text-ink-muted">
            Elige un PIN de {PIN_LENGTH} dígitos para entrar más rápido en este dispositivo.
          </p>
        </div>

        <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 [font:var(--text-small)]">
            Nuevo PIN
            <input
              name="pin"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={PIN_LENGTH}
              className="h-control border-[length:var(--line-hair)] border-ink bg-paper px-6 text-center text-ink [font:var(--text-heading)]"
            />
          </label>
          <label className="flex flex-col gap-2 [font:var(--text-small)]">
            Repite el PIN
            <input
              name="repeat"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={PIN_LENGTH}
              className="h-control border-[length:var(--line-hair)] border-ink bg-paper px-6 text-center text-ink [font:var(--text-heading)]"
            />
          </label>
          {error && <p className="[font:var(--text-small)] text-vino">{error}</p>}
          {reasons.length > 0 && (
            <ul className="flex flex-col gap-1 [font:var(--text-small)] text-vino">
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
          <button
            type="submit"
            disabled={pending}
            className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
          >
            Guardar PIN
          </button>
        </form>
      </div>
      {toast && (
        <Toast key={toast.id} message={toast.message} onClosed={() => setToast(undefined)} />
      )}
    </AuthShell>
  )
}
