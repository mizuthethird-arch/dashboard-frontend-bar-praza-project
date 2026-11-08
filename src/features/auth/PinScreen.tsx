import { useEffect, useState } from 'react'
import { forgetDevice, pinSignIn, type RememberedDevice } from './device'

export const REVOKED_NOTICE = 'Este dispositivo ya no está recordado. Entra con tu email.'
const PIN_LENGTH = 4
// The keypad as drawn: the empty cell is the gap left of the 0.
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'forgot', '0', 'back']

// The venue runs on Madrid time, whatever the visitor's clock says.
const timeFormat = new Intl.DateTimeFormat('es-ES', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Madrid',
})

function attemptsText(left: number): string {
  if (left === 1) return 'PIN incorrecto. Te queda 1 intento antes de bloquear el acceso.'
  return `PIN incorrecto. Te quedan ${left} intentos antes de bloquear el acceso.`
}

type Status =
  | { kind: 'idle' }
  | { kind: 'error'; message: string }
  | { kind: 'locked'; until: Date | null }
  | { kind: 'cooling'; seconds: number }

// The keys are flat boxes with a hairline border, as drawn: no shadow, the figure in bold.
const KEY_CLASS =
  'flex h-22 items-center justify-center border-[length:var(--line-hair)] border-ink bg-paper text-3xl font-semibold text-ink transition-colors hover:bg-ink hover:text-paper active:bg-ink active:text-paper focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40'

// The backspace is drawn as a bare icon, with no box around it.
function BackspaceIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M20 5H9l-7 7 7 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM18 9l-6 6M12 9l6 6" />
    </svg>
  )
}

// The PIN panel for a remembered device, drawn inside the shared sign-in shell. The sign-in
// itself is the server's cookies: the panel sends the four digits and shows what the API says.
export function PinScreen({
  device,
  onSignedIn,
  onEmail,
}: {
  device: RememberedDevice
  onSignedIn: () => void
  // Leaves for the email form. A notice explains why, when the device was refused.
  onEmail: (notice?: string) => void
}) {
  const [digits, setDigits] = useState('')
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState<Status>(
    device.lockedUntil && device.lockedUntil > new Date()
      ? { kind: 'locked', until: device.lockedUntil }
      : { kind: 'idle' },
  )
  const [forgetting, setForgetting] = useState(false)

  // A rate limit counts down one second at a time, then the keypad comes back on its own.
  useEffect(() => {
    if (status.kind !== 'cooling') return
    const timer = setTimeout(
      () =>
        setStatus(
          status.seconds > 1 ? { kind: 'cooling', seconds: status.seconds - 1 } : { kind: 'idle' },
        ),
      1000,
    )
    return () => clearTimeout(timer)
  }, [status])
  const cooling = status.kind === 'cooling'
  const locked = status.kind === 'locked'
  const disabled = pending || locked || cooling

  const submit = async (pin: string) => {
    setPending(true)
    const outcome = await pinSignIn(pin)
    setPending(false)
    setDigits('')
    if (outcome.ok) return onSignedIn()
    if (outcome.kind === 'wrong') {
      return setStatus({ kind: 'error', message: attemptsText(outcome.attemptsLeft) })
    }
    if (outcome.kind === 'locked') return setStatus({ kind: 'locked', until: outcome.lockedUntil })
    if (outcome.kind === 'revoked') return onEmail(REVOKED_NOTICE)
    if (outcome.kind === 'rate-limited') {
      return setStatus({ kind: 'cooling', seconds: outcome.retryAfterSeconds })
    }
    setStatus({
      kind: 'error',
      message: 'No pudimos conectar con el servidor. Inténtalo de nuevo.',
    })
  }

  const press = (key: string) => {
    if (disabled) return
    if (key === 'back') return setDigits((current) => current.slice(0, -1))
    if (digits.length >= PIN_LENGTH) return
    const next = digits + key
    setDigits(next)
    if (next.length === PIN_LENGTH) void submit(next)
  }

  if (forgetting) {
    return (
      <section className="flex flex-col gap-6" aria-labelledby="forget-title">
        <h1 id="forget-title" tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          ¿Olvidar este dispositivo?
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          La próxima vez tendrás que entrar con email y contraseña.
        </p>
        <button
          type="button"
          className="border-[length:var(--line-hair)] border-ink bg-action px-4 py-3 text-action-text shadow-block [font:var(--text-body)] font-semibold"
          onClick={async () => {
            if (await forgetDevice()) onEmail()
            else setForgetting(false)
          }}
        >
          Olvidar dispositivo
        </button>
        <button type="button" className="underline" onClick={() => setForgetting(false)}>
          Cancelar
        </button>
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-6" aria-labelledby="pin-title">
      <button
        type="button"
        onClick={() => onEmail()}
        className="flex items-center gap-2 self-start [font:var(--text-body)] font-semibold"
      >
        <span aria-hidden="true">←</span>
        Volver
      </button>

      <div className="flex flex-col gap-2">
        <h1 id="pin-title" tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Bienvenido de nuevo
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">Introduce tu PIN de 4 dígitos.</p>
      </div>

      {status.kind === 'locked' ? (
        <div role="alert" className="border-[length:var(--line-hair)] border-ink p-4">
          <p className="font-semibold">Acceso bloqueado · código 423</p>
          {status.until ? (
            <p>Podrás volver a intentarlo a las {timeFormat.format(status.until)}</p>
          ) : null}
        </div>
      ) : (
        <div role="group" aria-label="PIN" className="flex justify-center gap-3">
          {Array.from({ length: PIN_LENGTH }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className="flex size-16 items-center justify-center border-[length:var(--line-hair)] border-ink bg-paper"
            >
              {index < digits.length ? <span className="size-3 rounded-full bg-ink" /> : null}
            </span>
          ))}
        </div>
      )}

      {status.kind === 'error' ? (
        <p role="alert" className="text-center font-semibold">
          {status.message}
        </p>
      ) : null}
      {status.kind === 'cooling' ? (
        <p role="alert" className="text-center font-semibold">
          Demasiados intentos. Espera unos minutos.
        </p>
      ) : null}

      <div className="grid grid-cols-3 gap-3">
        {KEYS.map((key) => {
          if (key === 'forgot') {
            return (
              <button
                key={key}
                type="button"
                onClick={() => onEmail()}
                className="text-center [font:var(--text-small)] font-semibold text-action underline underline-offset-2"
              >
                ¿Olvidaste el PIN?
              </button>
            )
          }
          if (key === 'back') {
            return (
              <button
                key={key}
                type="button"
                aria-label="Borrar"
                disabled={disabled}
                onClick={() => press('back')}
                className="flex h-22 items-center justify-center text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                <BackspaceIcon />
              </button>
            )
          }
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => press(key)}
              className={KEY_CLASS}
            >
              {key}
            </button>
          )
        })}
      </div>

      <div className="flex flex-col items-center gap-3">
        <button type="button" className="underline" onClick={() => onEmail()}>
          Usar correo y contraseña
        </button>
        <button type="button" className="underline" onClick={() => setForgetting(true)}>
          Olvidar este dispositivo
        </button>
      </div>
    </section>
  )
}
