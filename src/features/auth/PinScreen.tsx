import { useEffect, useState } from 'react'
import { forgetDevice, pinSignIn, type RememberedDevice } from './device'

export const REVOKED_NOTICE = 'Este dispositivo ya no está recordado. Entra con tu email.'
const PIN_LENGTH = 4
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back']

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

// The PIN screen for a remembered device. The sign-in itself is the server's cookies: the
// screen only sends the four digits and shows what the API answers.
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
    setStatus({ kind: 'error', message: 'No pudimos conectar con el servidor. Inténtalo de nuevo.' })
  }

  const press = (key: string) => {
    if (disabled) return
    if (key === 'back') return setDigits((current) => current.slice(0, -1))
    if (!key || digits.length >= PIN_LENGTH) return
    const next = digits + key
    setDigits(next)
    if (next.length === PIN_LENGTH) void submit(next)
  }

  if (forgetting) {
    return (
      <section className="flex flex-col gap-4 p-6" aria-labelledby="forget-title">
        <h1 id="forget-title" className="[font:var(--text-heading)]">
          ¿Olvidar este dispositivo?
        </h1>
        <p className="text-ink-muted">
          La próxima vez tendrás que entrar con email y contraseña.
        </p>
        <button
          type="button"
          className="rounded-md bg-ink px-4 py-3 font-semibold text-paper"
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
    <section className="flex flex-col gap-5 p-6" aria-labelledby="pin-title">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-12 place-items-center rounded-full bg-ink font-semibold text-paper"
        >
          {device.initials}
        </span>
        <div>
          <h1 id="pin-title" className="[font:var(--text-heading)]">
            Hola, {device.displayName}
          </h1>
          <p className="text-ink-muted">{device.emailMasked}</p>
        </div>
      </div>
      <p className="[font:var(--text-small)] tracking-wide text-ink-muted uppercase">
        Dispositivo recordado · {device.name}
      </p>

      {status.kind === 'locked' ? (
        <div role="alert" className="rounded-md border border-ink p-4">
          <p className="font-semibold">Acceso bloqueado · código 423</p>
          {status.until ? (
            <p>Podrás volver a intentarlo a las {timeFormat.format(status.until)}</p>
          ) : null}
        </div>
      ) : (
        <div role="group" aria-label="PIN" className="flex justify-center gap-4">
          {Array.from({ length: PIN_LENGTH }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={`size-4 rounded-full border border-ink ${
                index < digits.length ? 'bg-ink' : ''
              }`}
            />
          ))}
        </div>
      )}

      {status.kind === 'error' ? (
        <p role="alert" className="text-center font-semibold text-ink">
          {status.message}
        </p>
      ) : null}
      {status.kind === 'cooling' ? (
        <p role="alert" className="text-center font-semibold text-ink">
          Demasiados intentos. Espera unos minutos.
        </p>
      ) : null}

      <div className="grid grid-cols-3 gap-3">
        {DIGITS.map((key) =>
          key === 'back' ? (
            <button
              key={key}
              type="button"
              aria-label="Borrar"
              disabled={disabled}
              onClick={() => press('back')}
              className="h-14 rounded-md border border-ink disabled:opacity-40"
            >
              ⌫
            </button>
          ) : key === '' ? (
            <span key="empty" aria-hidden="true" />
          ) : (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => press(key)}
              className="h-14 rounded-md border border-ink text-lg font-semibold disabled:opacity-40"
            >
              {key}
            </button>
          ),
        )}
      </div>

      <div className="flex flex-col items-center gap-3">
        <button type="button" className="underline" onClick={() => setForgetting(true)}>
          Olvidar este dispositivo
        </button>
        <button type="button" className="underline" onClick={() => onEmail()}>
          No soy yo · Entrar con email
        </button>
      </div>

      {locked ? (
        <button
          type="button"
          className="rounded-md bg-ink px-4 py-3 font-semibold text-paper"
          onClick={() => onEmail()}
        >
          Entrar con email
        </button>
      ) : null}
    </section>
  )
}
