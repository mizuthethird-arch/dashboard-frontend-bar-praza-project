import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PRIMARY_BUTTON, TEXT_ACTION } from './controls'
import { forgetDevice, pinSignIn, type RememberedDevice } from './device'
import { SpinnerIcon } from './SpinnerIcon'

export const REVOKED_NOTICE = 'Este dispositivo ya no está recordado. Entra con tu email.'
const CONNECTION_MESSAGE = 'No pudimos conectar con el servidor. Inténtalo de nuevo.'
const PIN_LENGTH = 4
// The keypad as drawn: the empty cell is the gap left of the 0.
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'forgot', '0', 'back']
// The message that explains why the keys are off: the lock, the wait, or the check.
const LOCK_ID = 'pin-lock'
const WAIT_ID = 'pin-wait'
const CHECK_ID = 'pin-check'
// The text that says the last PIN was wrong, for as long as the boxes show it.
const WRONG_ID = 'pin-wrong'
// The longest delay a timer can hold; a lock further away than this is re-armed on return.
const MAX_TIMER_MS = 2_147_483_647

// The venue runs on Madrid time, whatever the visitor's clock says.
const timeFormat = new Intl.DateTimeFormat('es-ES', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Madrid',
})

function attemptsText(left: number): string {
  if (left === 1) return 'PIN incorrecto. Te queda 1 intento.'
  return `PIN incorrecto. Te quedan ${left} intentos.`
}

type Status =
  | { kind: 'idle' }
  // The last PIN was refused: the boxes show it, and the message says how many tries are left,
  // until the next digit.
  | { kind: 'wrong'; attemptsLeft: number }
  | { kind: 'locked'; until: Date | null }
  | { kind: 'cooling'; seconds: number }

// Every key shows the same ring when the keyboard is on it.
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink'

// The keys are flat boxes with a hairline border, as drawn: no shadow, the figure in bold.
const KEY_CLASS = `flex h-22 items-center justify-center border-[length:var(--line-hair)] border-ink bg-paper text-3xl font-semibold text-ink transition-colors enabled:hover:bg-ink enabled:hover:text-paper enabled:active:bg-ink enabled:active:text-paper ${FOCUS} disabled:cursor-not-allowed disabled:opacity-40`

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

// The PIN panel for a remembered device. The sign-in page draws it as one of its views, so it
// slides in and out like the others. The sign-in itself is the server's cookies: the panel
// sends the four digits. A wrong PIN is written under the boxes; other refusals go to the
// page's toast through onNotify.
export function PinScreen({
  device,
  onSignedIn,
  onEmail,
  onDeviceGone,
  onNotify,
  onLocked,
  initialLock,
  headingRef,
}: {
  device: RememberedDevice
  onSignedIn: () => void
  // Leaves for the email form. A notice explains why, when the device was refused. It
  // answers false when the page does not take the change, and this view stays usable.
  onEmail: (notice?: string) => boolean | void
  // The API forgot or revoked this device, so the PIN must not be offered again.
  onDeviceGone?: () => void
  // Tells the page to show a message in its toast.
  onNotify?: (message: string) => void
  // The API locked the device until this time (or with no end time), so a return to this
  // view starts locked.
  onLocked?: (until: Date | null) => void
  // The lock the page kept from an earlier visit to this view; it wins over the device's.
  initialLock?: { until: Date | null } | null
  // The heading the page focuses when this view arrives.
  headingRef?: React.RefObject<HTMLHeadingElement | null>
}) {
  const [digits, setDigits] = useState('')
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState<Status>(() => {
    const lock = initialLock ?? (device.lockedUntil ? { until: device.lockedUntil } : null)
    if (!lock || (lock.until && lock.until <= new Date())) return { kind: 'idle' }
    return { kind: 'locked', until: lock.until }
  })
  // Counts refused PINs: a new count draws the boxes again, so the shake plays every time.
  const [refusals, setRefusals] = useState(0)
  const [forgetting, setForgetting] = useState(false)
  const [forgetPending, setForgetPending] = useState(false)
  // The visitor chose to leave: the view is sliding out and takes no more input.
  const [leaving, setLeaving] = useState(false)
  // False once the view is leaving or gone, so an answer that arrives late is dropped.
  const active = useRef(true)
  const ownHeading = useRef<HTMLHeadingElement>(null)
  const pinHeading = headingRef ?? ownHeading
  const forgetHeading = useRef<HTMLHeadingElement>(null)
  const firstKey = useRef<HTMLButtonElement>(null)
  const keypad = useRef<HTMLDivElement>(null)
  // Set when the keypad should take focus back as soon as it is on again.
  const wantsKeyFocus = useRef(false)
  const forgetButton = useRef<HTMLButtonElement>(null)
  const wantsForgetFocus = useRef(false)

  // A rate limit counts down one second at a time, then the keypad comes back on its own.
  useEffect(() => {
    if (status.kind !== 'cooling') return
    const timer = setTimeout(() => {
      if (status.seconds > 1) return setStatus({ ...status, seconds: status.seconds - 1 })
      wantsKeyFocus.current = true
      setStatus({ kind: 'idle' })
    }, 1000)
    return () => clearTimeout(timer)
  }, [status])

  // A lock with an end time lifts by itself, like the wait does.
  useEffect(() => {
    if (status.kind !== 'locked' || !status.until) return
    const until = status.until
    const left = Math.min(Math.max(0, until.getTime() - Date.now()), MAX_TIMER_MS)
    const timer = setTimeout(() => {
      // A lock further away than one timer can wait arms the next stretch.
      if (until.getTime() > Date.now()) return setStatus({ ...status })
      wantsKeyFocus.current = true
      setStatus({ kind: 'idle' })
    }, left)
    return () => clearTimeout(timer)
  }, [status])
  const cooling = status.kind === 'cooling'
  const locked = status.kind === 'locked'
  const wrong = status.kind === 'wrong'
  const disabled = pending || locked || cooling || leaving
  const describedBy = pending
    ? CHECK_ID
    : locked
      ? LOCK_ID
      : cooling
        ? WAIT_ID
        : wrong
          ? WRONG_ID
          : undefined

  // Each view takes focus on its heading, so a screen reader starts reading from the top.
  useEffect(() => {
    ;(forgetting ? forgetHeading : pinHeading).current?.focus()
  }, [forgetting, pinHeading])

  // A disabled key cannot keep focus: once the keys are back on, the first one gets it, unless
  // the visitor has moved to a link meanwhile.
  useEffect(() => {
    if (disabled || !wantsKeyFocus.current) return
    wantsKeyFocus.current = false
    const focused = document.activeElement
    const neutral =
      !focused ||
      focused === document.body ||
      focused === pinHeading.current ||
      keypad.current?.contains(focused)
    if (neutral) firstKey.current?.focus()
  }, [disabled, pinHeading])

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  const notify = (message: string) => onNotify?.(message)

  // Leaves for the email form once: the view slides out, and nothing it was waiting for
  // may act on the page afterwards.
  const leave = (notice?: string) => {
    if (!active.current) return
    active.current = false
    setLeaving(true)
    const accepted = notice ? onEmail(notice) : onEmail()
    if (accepted === false) {
      active.current = true
      setLeaving(false)
    }
  }

  const submit = async (pin: string) => {
    setPending(true)
    const outcome = await pinSignIn(pin)
    // What the page must know holds whether or not this view is still here; only what this
    // view would show or do is dropped once it has left.
    if (!outcome.ok && outcome.kind === 'locked') onLocked?.(outcome.lockedUntil)
    if (!outcome.ok && outcome.kind === 'revoked') onDeviceGone?.()
    if (!active.current) return
    // A success leaves the keys off: the route is about to move on.
    if (outcome.ok) return onSignedIn()
    setPending(false)
    // A wrong PIN stays on the boxes until the next digit; any other refusal clears them.
    if (outcome.kind !== 'wrong') setDigits('')
    if (outcome.kind === 'locked') return setStatus({ kind: 'locked', until: outcome.lockedUntil })
    if (outcome.kind === 'revoked') return leave(REVOKED_NOTICE)
    if (outcome.kind === 'rate-limited') {
      const seconds = outcome.retryAfterSeconds
      notify(`Demasiados intentos. Espera ${seconds} s para volver a probar.`)
      return setStatus({ kind: 'cooling', seconds })
    }
    wantsKeyFocus.current = true
    if (outcome.kind === 'wrong') {
      setRefusals((count) => count + 1)
      return setStatus({ kind: 'wrong', attemptsLeft: outcome.attemptsLeft })
    }
    notify(CONNECTION_MESSAGE)
  }

  const press = (key: string) => {
    if (disabled) return
    // The mark on the boxes is about the last attempt: it ends when the next one starts, and
    // the next attempt starts from empty.
    const base = wrong ? '' : digits
    if (wrong) setStatus({ kind: 'idle' })
    if (key === 'back') return setDigits(base.slice(0, -1))
    const next = base + key
    setDigits(next)
    if (next.length === PIN_LENGTH) void submit(next)
  }

  // The digits and Backspace also work from the physical keyboard. The listener is renewed in
  // the commit itself, so a key pressed right after a render never meets the last render's state.
  useLayoutEffect(() => {
    if (forgetting) return
    const onKeyDown = (event: KeyboardEvent) => {
      // A held key would fill the whole PIN on its own.
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (/^[0-9]$/.test(event.key)) press(event.key)
      else if (event.key === 'Backspace') press('back')
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  const forget = async () => {
    setForgetPending(true)
    const forgotten = await forgetDevice()
    if (forgotten) onDeviceGone?.()
    if (!active.current) return
    if (forgotten) return leave()
    setForgetPending(false)
    notify('No pudimos olvidar este dispositivo. Inténtalo de nuevo.')
    wantsForgetFocus.current = true
  }

  // A disabled button cannot keep focus: after a refusal the button gets it back.
  useEffect(() => {
    if (forgetPending || !wantsForgetFocus.current) return
    wantsForgetFocus.current = false
    forgetButton.current?.focus()
  }, [forgetPending])

  if (forgetting) {
    return (
      <section className="flex flex-col gap-6" aria-labelledby="forget-title">
        <h1
          id="forget-title"
          ref={forgetHeading}
          tabIndex={-1}
          className="[font:var(--text-heading)] outline-none"
        >
          ¿Olvidar este dispositivo?
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          La próxima vez tendrás que entrar con email y contraseña.
        </p>
        {forgetPending ? (
          <p role="status" className="text-center font-semibold">
            Olvidando dispositivo…
          </p>
        ) : null}
        <button
          type="button"
          ref={forgetButton}
          disabled={forgetPending}
          className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
          onClick={forget}
        >
          Olvidar dispositivo
        </button>
        <button
          type="button"
          disabled={forgetPending}
          className={`${TEXT_ACTION} self-center underline disabled:pointer-events-none disabled:opacity-40`}
          onClick={() => setForgetting(false)}
        >
          Cancelar
        </button>
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-6" aria-labelledby="pin-title">
      <button
        type="button"
        disabled={leaving}
        onClick={() => leave()}
        className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
      >
        <span aria-hidden="true">←</span>
        Volver
      </button>

      <div className="flex flex-col gap-2">
        <h1
          id="pin-title"
          ref={pinHeading}
          tabIndex={-1}
          className="[font:var(--text-heading)] outline-none"
        >
          Bienvenido de nuevo
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">Introduce tu PIN de 4 dígitos.</p>
      </div>

      {locked ? (
        <div
          id={LOCK_ID}
          role="alert"
          className="border-[length:var(--line-hair)] border-ink p-4 text-center"
        >
          <p className="font-semibold">Acceso bloqueado · código 423</p>
          {status.until ? (
            <p>Podrás volver a intentarlo a las {timeFormat.format(status.until)}</p>
          ) : null}
        </div>
      ) : (
        <>
          <div
            key={refusals}
            role="group"
            aria-label="PIN"
            aria-busy={pending}
            aria-describedby={wrong ? WRONG_ID : undefined}
            data-shake={wrong ? '' : undefined}
            className="flex justify-center gap-3"
          >
            {Array.from({ length: PIN_LENGTH }, (_, index) => (
              <span
                key={index}
                aria-hidden="true"
                className={`flex size-16 items-center justify-center border-[length:var(--line-hair)] bg-paper ${wrong ? 'border-vino' : 'border-ink'}`}
              >
                {index < digits.length ? <span className="size-3 rounded-full bg-ink" /> : null}
              </span>
            ))}
          </div>
          <p role="status" className="sr-only">
            {digits.length} de {PIN_LENGTH} dígitos introducidos
          </p>
          {status.kind === 'wrong' ? (
            <p id={WRONG_ID} className="text-center font-semibold text-vino">
              {attemptsText(status.attemptsLeft)}
            </p>
          ) : null}
        </>
      )}

      {/* The countdown ticks every second: a timer is not announced on each tick. */}
      {cooling ? (
        <p id={WAIT_ID} role="timer" className="text-center font-semibold">
          Demasiados intentos. Vuelve a intentarlo en {status.seconds} s.
        </p>
      ) : null}
      {pending ? (
        <div id={CHECK_ID} role="status" className="flex items-center justify-center gap-3">
          <SpinnerIcon className="size-6" />
          <p className="font-semibold">Comprobando PIN…</p>
        </div>
      ) : null}

      <div ref={keypad} className="grid grid-cols-3 gap-3">
        {KEYS.map((key) => {
          if (key === 'forgot') {
            return (
              <button
                key={key}
                type="button"
                disabled={leaving}
                onClick={() => leave()}
                className={`${TEXT_ACTION} text-center leading-tight underline underline-offset-2`}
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
                aria-describedby={describedBy}
                disabled={disabled}
                onClick={() => press('back')}
                className={`flex h-22 items-center justify-center text-ink transition-colors enabled:hover:bg-ink enabled:hover:text-paper enabled:active:bg-ink enabled:active:text-paper ${FOCUS} disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <BackspaceIcon />
              </button>
            )
          }
          return (
            <button
              key={key}
              ref={key === '1' ? firstKey : undefined}
              type="button"
              aria-describedby={describedBy}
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
        <button
          type="button"
          disabled={leaving}
          className={`${TEXT_ACTION} underline`}
          onClick={() => leave()}
        >
          Usar correo y contraseña
        </button>
        <button
          type="button"
          disabled={leaving}
          className={`${TEXT_ACTION} underline`}
          onClick={() => setForgetting(true)}
        >
          Olvidar este dispositivo
        </button>
      </div>
    </section>
  )
}
