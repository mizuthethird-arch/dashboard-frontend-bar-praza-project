import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import {
  applyTheme,
  appliedTheme,
  currentTheme,
  saveTheme,
  subscribeTheme,
  type Theme,
} from '../theme/theme-preference'
import { revealOriginFrom, startThemeReveal } from '../theme/theme-reveal'
import { LoginArtwork } from './LoginArtwork'
import { UNAVAILABLE_MESSAGE, type AuthOutcome } from './api'
import { CONTROL, PRIMARY_BUTTON, PRIMARY_REST, QUIET_BUTTON, TEXT_ACTION } from './controls'
import { GOOGLE_FAILED_MESSAGE } from './google-callback'
import { GoogleIcon } from './GoogleIcon'
import { GoogleLeaving } from './GoogleScreens'
import type { RememberedDevice } from './device'
import { ForgetDeviceView } from './ForgetDeviceView'
import { PinScreen } from './PinScreen'
import { SpinnerIcon } from './SpinnerIcon'
import { savedRememberDevice, saveRememberDevice } from './remember-device'
import {
  NO_ACCESS_MESSAGE,
  codeRefusalMessage,
  requestMagicLink,
  requestRefusalMessage,
  verifyMagicCode,
} from './magic-link'
import { homeFor } from './magic-route'
import { requestPasswordReset, resetRefusalMessage } from './password-reset'
import { readSession } from './session'
import { LOADING_MS, LOCK_MS, TOAST_EXIT_MS, TOAST_MS } from './sign-in-timing'
import { PIN_NEW_ROUTE } from './routes'
import {
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  validateEmail,
  validatePassword,
  type FieldResult,
} from './validation'

const WORDMARK_LETTERS = 'PRAZA'.split('')

const SECONDARY_BUTTON = `${CONTROL} cursor-not-allowed border-[length:var(--line-hair)] border-dashed border-ink-muted bg-paper text-ink-muted`

// How long Reenviar waits before a second link can be asked for.
const RESEND_COOLDOWN_SECONDS = 60

const SENT_MESSAGE =
  'Te hemos enviado un código y un enlace. Introduce el código o pulsa el enlace.'

const CODE_LENGTH = 6

const RESET_SENT_MESSAGE =
  'Si el email pertenece al equipo, te hemos enviado un enlace para crear una contraseña nueva.'

export const FIELD =
  'min-h-[var(--control-min-height)] w-full border-[length:var(--line-hair)] border-ink bg-paper px-4 py-3 text-ink [font:var(--text-body)] placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink'

const PIN_HELP_ID = 'login-pin-help'

type View =
  | 'options'
  | 'pin'
  | 'forget'
  | 'forgot-pin'
  | 'email'
  | 'magic'
  | 'sent'
  | 'reset'
  | 'reset-sent'
  | 'lock'
  | 'loading'
  | 'google'

// The waiting views stand alone: no theme toggle, no way back mid sign-in.
const WAITING_VIEWS: View[] = ['lock', 'loading', 'google']

type Motion = 'rest' | 'leave' | 'enter'

// Must match --panel-duration in tokens.css: the new panel mounts when the old one
// has finished leaving.
const PANEL_LEAVE_MS = 240

type HeadingRef = React.RefObject<HTMLHeadingElement | null>

function BrandBand() {
  return (
    <div
      role="img"
      aria-label="Bar Praza"
      className="flex w-[var(--band-width-mobile)] shrink-0 flex-col items-center justify-center gap-[var(--wordmark-label-gap)] bg-band px-0 py-6 xl:w-[var(--band-width)]"
    >
      <div
        aria-hidden="true"
        className="flex flex-col gap-[var(--wordmark-gap-mobile)] text-naranja [font-family:var(--typeface-display)] text-[length:var(--wordmark-letter-size-mobile)] leading-none xl:gap-[var(--wordmark-gap)] xl:text-[length:var(--wordmark-letter-size)]"
      >
        {WORDMARK_LETTERS.map((letter, index) => (
          <span key={index}>{letter}</span>
        ))}
      </div>
      <span
        aria-hidden="true"
        className="tracking-[var(--wordmark-tracking)] text-on-band [font:var(--text-band-label-mobile)] xl:text-[length:var(--wordmark-label-size)] xl:leading-none"
      >
        BAR
      </span>
    </div>
  )
}

function MailIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="14" />
      <path d="M3 6 L12 13 L21 6" />
    </svg>
  )
}

function PinIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="5" y="11" width="14" height="10" />
      <path d="M8 11 V8 A4 4 0 0 1 16 8 V11" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
      <circle cx="17.5" cy="6.5" r="1.6" stroke="none" className="fill-naranja" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12 C5 6.5 8.5 4.5 12 4.5 C15.5 4.5 19 6.5 22 12 C19 17.5 15.5 19.5 12 19.5 C8.5 19.5 5 17.5 2 12 Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12 C5 6.5 8.5 4.5 12 4.5 C15.5 4.5 19 6.5 22 12 C19 17.5 15.5 19.5 12 19.5 C8.5 19.5 5 17.5 2 12 Z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M4 4 L20 20" />
    </svg>
  )
}

const FIELD_INVALID = 'border-vino focus-visible:outline-vino'

// Without matchMedia the motion preference is unknown, so nothing animates.
const canAnimate = () =>
  typeof window.matchMedia === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function errorOf(result: FieldResult) {
  return result.ok ? undefined : result.message
}

type TextFieldProps = {
  id: string
  name: string
  type: 'text' | 'email' | 'password'
  autoComplete: 'email' | 'current-password' | 'new-password' | 'name'
  placeholder: string
  label: string
  maxLength: number
  // The value the field starts with. The typed value is read from the form, as for every field.
  defaultValue?: string
  hideLabel?: boolean
  // A password field gets a button that shows or hides what was typed.
  revealable?: boolean
  error?: string
  // The typed value was refused: outlined like an error, with the message told elsewhere.
  invalid?: boolean
  onEdit: () => void
}

// One field with its label and its (generic) error: the error is announced and tied
// to the input, and the typed value is never rendered anywhere else.
export function TextField({
  id,
  name,
  type,
  autoComplete,
  placeholder,
  label,
  maxLength,
  defaultValue,
  hideLabel = false,
  revealable = false,
  error,
  invalid = false,
  onEdit,
}: TextFieldProps) {
  const errorId = `${id}-error`
  const [revealed, setRevealed] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : '[font:var(--text-price)]'}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={revealable && revealed ? 'text' : type}
          autoComplete={autoComplete}
          maxLength={maxLength}
          defaultValue={defaultValue}
          required
          placeholder={placeholder}
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={onEdit}
          className={`${FIELD} ${revealable ? 'pr-14' : ''} ${error || invalid ? FIELD_INVALID : ''}`}
        />
        {revealable && (
          <button
            type="button"
            aria-label="Mostrar contraseña"
            aria-pressed={revealed}
            aria-controls={id}
            onClick={() => setRevealed((current) => !current)}
            className="absolute inset-y-0 right-0 flex w-14 items-center justify-center text-ink hover:bg-ink hover:text-paper active:bg-ink active:text-paper focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-ink"
          >
            {revealed ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-vino [font:var(--text-small)]">
          {error}
        </p>
      )}
    </div>
  )
}

// Validation is a UX layer: the browser's own bubbles are off (noValidate) so every
// message is ours, fixed and generic. The submit is always cancelled here.
function readField(form: HTMLFormElement, name: string) {
  return String(new FormData(form).get(name))
}

function focusField(form: HTMLFormElement, name: string) {
  ;(form.elements.namedItem(name) as HTMLInputElement | null)?.focus()
}

export function ArrowLeftIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 12H4 M10 6l-6 6 6 6" />
    </svg>
  )
}

function ThemeToggle() {
  // The theme on screen. Reading <html> rather than storage keeps the label right when a
  // theme is applied from outside, and when storage refuses the choice.
  const theme = useSyncExternalStore(subscribeTheme, appliedTheme)

  // On mount, shows the saved or system theme. The app applies it before the first render
  // already; this covers the control mounting on its own.
  useEffect(() => {
    applyTheme(currentTheme())
  }, [])

  const toggleTheme = (event: React.MouseEvent<HTMLButtonElement>) => {
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // The theme is written inside the update callback, before the browser snapshots
    // the page, so the reveal shows the new theme growing out of the control. The next
    // theme is read there, not at the press: an earlier press's reveal may not have run yet.
    startThemeReveal(
      () => {
        const next: Theme = appliedTheme() === 'night' ? 'day' : 'night'
        saveTheme(next)
        flushSync(() => applyTheme(next))
      },
      revealOriginFrom(event.currentTarget),
      prefersReducedMotion,
    )
  }

  return (
    <button
      type="button"
      aria-label={theme === 'night' ? 'Activar modo día' : 'Activar modo noche'}
      onClick={toggleTheme}
      className="flex size-12 items-center justify-center self-end border-[length:var(--line-hair)] border-ink bg-icon text-icon-text shadow-block hover:border-icon-invert-text active:border-icon-invert-text hover:bg-icon-invert active:bg-icon-invert hover:text-icon-invert-text active:text-icon-invert-text hover:shadow-icon-invert focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
    >
      {theme === 'night' ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}

function AccessOptions({
  headingRef,
  onEmail,
  onGoogle,
  googleBusy = false,
  onPin,
}: {
  headingRef: HeadingRef
  onEmail: () => void
  // Set only when Google sign-in is configured; otherwise the Google option is not shown.
  onGoogle?: () => Promise<void>
  // True while a Google sign-in is starting: the option reads as busy and takes no second press.
  googleBusy?: boolean
  // Set only when this browser has a remembered device; otherwise the PIN option stays off.
  onPin?: () => void
}) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Acceso del equipo
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          Solo para el personal de Bar Praza. Inicia sesión con tu cuenta del equipo.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <button type="button" onClick={onEmail} className={PRIMARY_BUTTON}>
          <MailIcon />
          Continuar con correo
        </button>

        {onGoogle && (
          <button
            type="button"
            aria-disabled={googleBusy}
            onClick={() => void onGoogle()}
            className={QUIET_BUTTON}
          >
            <GoogleIcon />
            Continuar con Google
          </button>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={!onPin}
            onClick={onPin}
            aria-describedby={PIN_HELP_ID}
            className={onPin ? QUIET_BUTTON : SECONDARY_BUTTON}
          >
            <PinIcon />
            Continuar con PIN
          </button>
          <p id={PIN_HELP_ID} className="[font:var(--text-small)] text-ink-muted">
            El PIN se activa en los dispositivos en los que ya has iniciado sesión con tu correo.
          </p>
        </div>
      </div>

      <p className="mt-2 text-center [font:var(--text-caption)] text-ink-muted">
        Uso interno. Si no tienes acceso, pide ayuda a tu responsable.
      </p>
    </>
  )
}

function EmailSignIn({
  headingRef,
  onBack,
  onMagicLink,
  onForgot,
  onSignIn,
}: {
  headingRef: HeadingRef
  onBack: () => void
  onMagicLink: () => void
  onForgot: () => void
  onSignIn: (email: string, password: string, rememberDevice: boolean) => Promise<AuthOutcome>
}) {
  // While the API answers the form stays on screen, busy. A refusal leaves it as it was
  // (no view swap), with the email kept and the password emptied.
  const [pending, setPending] = useState(false)
  // The API refused what was typed: both fields stay outlined until the next try.
  const [refused, setRefused] = useState(false)
  // Off until the visitor ticks it; the choice is kept on this device for the next visit.
  const [rememberDevice, setRememberDevice] = useState(savedRememberDevice)
  const busy = useRef(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy.current) return
    const form = event.currentTarget
    const next = {
      email: errorOf(validateEmail(readField(form, 'email'))),
      password: errorOf(validatePassword(readField(form, 'password'))),
    }
    setErrors(next)
    if (next.email) return focusField(form, 'email')
    if (next.password) return focusField(form, 'password')
    busy.current = true
    setPending(true)
    setRefused(false)
    const outcome = await onSignIn(
      readField(form, 'email'),
      readField(form, 'password'),
      rememberDevice,
    )
    // An accepted sign-in stays busy while the form slides out.
    if (outcome.ok) return
    busy.current = false
    setPending(false)
    setRefused(outcome.invalidInput === true)
    ;(form.elements.namedItem('password') as HTMLInputElement).value = ''
    focusField(form, 'password')
  }

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
      >
        <ArrowLeftIcon />
        Volver
      </button>

      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Iniciar sesión
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          Usa el correo y la contraseña de tu cuenta del equipo.
        </p>
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-6">
        <TextField
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nombre@praza.es"
          label="Correo electrónico"
          maxLength={MAX_EMAIL_LENGTH}
          error={errors.email}
          invalid={refused}
          onEdit={() => setErrors((current) => ({ ...current, email: undefined }))}
        />

        <div className="flex flex-col gap-2">
          <TextField
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Tu contraseña"
            label="Contraseña"
            maxLength={MAX_PASSWORD_LENGTH}
            revealable
            error={errors.password}
            invalid={refused}
            onEdit={() => setErrors((current) => ({ ...current, password: undefined }))}
          />
          <button
            type="button"
            onClick={onForgot}
            className={`${TEXT_ACTION} -mr-2 self-end text-ink underline [font:var(--text-small)]`}
          >
            ¿Olvidaste la contraseña?
          </button>
        </div>

        <label className="flex items-center gap-3 [font:var(--text-small)]">
          <input
            type="checkbox"
            name="rememberDevice"
            checked={rememberDevice}
            onChange={(event) => {
              setRememberDevice(event.currentTarget.checked)
              saveRememberDevice(event.currentTarget.checked)
            }}
            className="size-5 shrink-0 accent-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
          />
          Recordar este dispositivo
        </label>

        {pending ? (
          <button type="submit" disabled aria-busy="true" className={`${PRIMARY_REST} opacity-60`}>
            Iniciando sesión...
          </button>
        ) : (
          <button type="submit" className={PRIMARY_BUTTON}>
            Iniciar sesión
          </button>
        )}
      </form>

      <div
        aria-hidden="true"
        className="flex items-center gap-4 text-ink-muted [font:var(--text-small)]"
      >
        <span className="h-0 flex-1 border-t-[length:var(--line-hair)] border-ink-muted" />o
        <span className="h-0 flex-1 border-t-[length:var(--line-hair)] border-ink-muted" />
      </div>

      <div className="flex flex-col gap-2">
        <button type="button" onClick={onMagicLink} className={QUIET_BUTTON}>
          Entrar con un enlace por email
        </button>
        <p className="[font:var(--text-small)] text-ink-muted">
          Te llegará un enlace al correo para entrar sin contraseña. Caduca en 15 minutos.
        </p>
      </div>
    </>
  )
}

function LockIcon() {
  return (
    <svg
      data-lock
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-20 overflow-visible"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="5" y="11" width="14" height="10" />
      <path data-lock-shackle d="M8 11 V8 A4 4 0 0 1 16 8 V11" />
      <circle cx="12" cy="15" r="1.4" stroke="none" className="fill-naranja" />
      <path d="M12 16.4 V18" />
    </svg>
  )
}

function LockView({ headingRef }: { headingRef: HeadingRef }) {
  return (
    <div className="flex flex-col items-center gap-4 text-ink">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        Iniciando sesión
      </h1>
      <LockIcon />
    </div>
  )
}

function LoadingView({ headingRef }: { headingRef: HeadingRef }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4 text-ink">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        Iniciando sesión
      </h1>
      <SpinnerIcon />
      <p className="text-ink-muted [font:var(--text-body)]">Entrando...</p>
    </div>
  )
}

// The six digits of the code, in boxes like the PIN. Each box takes one digit and moves on to
// the next; Backspace goes back; a pasted code fills the boxes. The sixth digit sends the code
// at once, and the button sends whatever is complete. While a code is being checked the boxes
// and the button are off, so it is sent once. The parent remounts it (through key) after a
// wrong code or a new link, which empties the boxes; with `retry` the first box takes focus.
function CodeBoxes({
  onSubmit,
  pending,
  retry,
}: {
  onSubmit: (code: string) => void
  pending: boolean
  retry: boolean
}) {
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: CODE_LENGTH }, () => ''),
  )
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  const code = digits.join('')

  useEffect(() => {
    if (retry) boxes.current[0]?.focus()
  }, [retry])

  // Writes digits from `start` on, focuses the next empty box, and sends a full code at once.
  const fill = (start: number, typed: string) => {
    const next = [...digits]
    typed.split('').forEach((digit, offset) => {
      if (start + offset < CODE_LENGTH) next[start + offset] = digit
    })
    setDigits(next)
    const focusAt = Math.min(start + typed.length, CODE_LENGTH - 1)
    boxes.current[focusAt]?.focus()
    if (!pending && next.every((digit) => digit !== '')) onSubmit(next.join(''))
  }

  const box = (index: number) => (
    <input
      key={index}
      ref={(node) => {
        boxes.current[index] = node
      }}
      type="text"
      inputMode="numeric"
      autoComplete={index === 0 ? 'one-time-code' : 'off'}
      aria-label={`Dígito ${index + 1} de ${CODE_LENGTH}`}
      value={digits[index]}
      disabled={pending}
      maxLength={CODE_LENGTH}
      onChange={(event) => {
        const typed = event.currentTarget.value.replace(/\D/g, '')
        if (typed === '') {
          const cleared = [...digits]
          cleared[index] = ''
          return setDigits(cleared)
        }
        fill(index, typed.slice(-1))
      }}
      onKeyDown={(event) => {
        if (event.key === 'Backspace' && digits[index] === '' && index > 0) {
          boxes.current[index - 1]?.focus()
        }
      }}
      onPaste={(event) => {
        event.preventDefault()
        fill(index, event.clipboardData.getData('text').replace(/\D/g, ''))
      }}
      className="size-16 border-[length:var(--line-hair)] border-ink bg-paper text-center text-ink [font:var(--text-heading)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink disabled:opacity-40"
    />
  )

  return (
    <>
      <div
        role="group"
        aria-label={`Código de ${CODE_LENGTH} dígitos`}
        className="flex justify-center gap-3"
      >
        {Array.from({ length: CODE_LENGTH }, (_, index) => box(index))}
      </div>
      <button
        type="button"
        disabled={pending || code.length < CODE_LENGTH}
        onClick={() => onSubmit(code)}
        className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
      >
        Iniciar sesión
      </button>
    </>
  )
}

// What the code screen shows: the boxes while a code can be typed, or the state that ends it.
export type CodeState = 'open' | 'expired' | 'no-access'

const CODE_STATE_TITLE: Record<Exclude<CodeState, 'open'>, string> = {
  expired: 'El código ha caducado.',
  'no-access': NO_ACCESS_MESSAGE,
}

function LinkSent({
  headingRef,
  onBack,
  onResend,
  onPassword,
  onCode,
  codePending,
  codeKey,
  codeState,
  onNewCode,
  onStart,
}: {
  headingRef: HeadingRef
  onBack: () => void
  onResend: () => void
  onPassword: () => void
  // The visitor typed all six digits, or pressed the button.
  onCode: (code: string) => void
  // True while a code is being checked: the boxes and the buttons are off.
  codePending: boolean
  // Changes after a wrong code or a new link, so the boxes are empty for the next try.
  codeKey: number
  codeState: CodeState
  // Asks for a new code to the same email.
  onNewCode: () => void
  // Leaves the code for the sign-in options.
  onStart: () => void
}) {
  // Reenviar waits for the cooldown before it can be pressed again; the count starts when the
  // link is sent, and again each time Reenviar is pressed.
  // The count is read against a deadline, so a late tick never drifts the count.
  const [resendAt, setResendAt] = useState(() => Date.now() + RESEND_COOLDOWN_SECONDS * 1000)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((resendAt - now) / 1000))
  const resend = () => {
    setResendAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000)
    setNow(Date.now())
    onResend()
  }

  const ended = codeState !== 'open'

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
      >
        <ArrowLeftIcon />
        Volver
      </button>

      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          {ended ? CODE_STATE_TITLE[codeState] : 'Revisa tu correo'}
        </h1>
        {!ended && <p className="[font:var(--text-body)] text-ink-muted">{SENT_MESSAGE}</p>}
      </div>

      {codeState === 'expired' && (
        <button type="button" disabled={codePending} onClick={onNewCode} className={PRIMARY_BUTTON}>
          Pedir un código nuevo
        </button>
      )}
      {codeState === 'no-access' && (
        <button type="button" onClick={onStart} className={PRIMARY_BUTTON}>
          Volver al inicio de sesión
        </button>
      )}
      {codeState === 'open' && (
        <>
          <CodeBoxes key={codeKey} onSubmit={onCode} pending={codePending} retry={codeKey > 0} />
          <div className="flex flex-col gap-4">
            <button
              type="button"
              disabled={seconds > 0 || codePending}
              onClick={resend}
              className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
            >
              {seconds > 0 ? `Reenviar en ${seconds} s` : 'Reenviar'}
            </button>
          </div>
        </>
      )}

      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={onPassword}
          className={`${TEXT_ACTION} self-center text-naranja-text underline`}
        >
          Usar contraseña
        </button>
      </div>
    </>
  )
}

// The forgot-password request: an email, and a link that sets a new password is sent if the
// email belongs to the team. A refusal is told in the toast and the form stays as it is.
function EmailRequest({
  headingRef,
  title,
  body,
  submitLabel,
  onBack,
  onRequest,
  pending,
}: {
  headingRef: HeadingRef
  title: string
  body: string
  submitLabel: string
  onBack: () => void
  onRequest: (email: string) => void
  pending: boolean
}) {
  const [error, setError] = useState<string>()

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const message = errorOf(validateEmail(readField(form, 'email')))
    setError(message)
    if (message) return focusField(form, 'email')
    onRequest(readField(form, 'email'))
  }

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
      >
        <ArrowLeftIcon />
        Volver
      </button>

      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          {title}
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">{body}</p>
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField
          id="reset-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nombre@praza.es"
          label="Correo electrónico"
          maxLength={MAX_EMAIL_LENGTH}
          error={error}
          onEdit={() => setError(undefined)}
        />

        <button
          type="submit"
          disabled={pending}
          className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
        >
          {submitLabel}
        </button>
      </form>
    </>
  )
}

// The same screen for every email the API accepts, known or not.
function PasswordResetSent({
  headingRef,
  onBack,
  onResend,
}: {
  headingRef: HeadingRef
  onBack: () => void
  onResend: () => void
}) {
  // Reenviar waits for the cooldown; the count starts when the request is sent and again on each press.
  const [resendAt, setResendAt] = useState(() => Date.now() + RESEND_COOLDOWN_SECONDS * 1000)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((resendAt - now) / 1000))
  const resend = () => {
    setResendAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000)
    setNow(Date.now())
    onResend()
  }

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
      >
        <ArrowLeftIcon />
        Volver
      </button>

      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Revisa tu correo
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">{RESET_SENT_MESSAGE}</p>
      </div>

      <div className="flex flex-col gap-4">
        <button
          type="button"
          disabled={seconds > 0}
          onClick={resend}
          className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
        >
          {seconds > 0 ? `Reenviar en ${seconds} s` : 'Reenviar'}
        </button>
      </div>
    </>
  )
}

function MagicLinkSignIn({
  headingRef,
  onBack,
  onRequest,
}: {
  headingRef: HeadingRef
  onBack: () => void
  // Asks for the link. The page moves to the sent view, or tells a refusal in its toast.
  onRequest: (email: string, rememberDevice: boolean) => void
}) {
  const [error, setError] = useState<string>()
  const [rememberDevice, setRememberDevice] = useState(savedRememberDevice)

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const message = errorOf(validateEmail(readField(form, 'email')))
    setError(message)
    if (message) return focusField(form, 'email')
    onRequest(readField(form, 'email'), rememberDevice)
  }

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
      >
        <ArrowLeftIcon />
        Volver
      </button>

      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Iniciar sesión
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          Te llegará un enlace al correo para entrar sin contraseña.
        </p>
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField
          id="magic-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nombre@praza.es"
          label="Correo electrónico"
          maxLength={MAX_EMAIL_LENGTH}
          hideLabel
          error={error}
          onEdit={() => setError(undefined)}
        />

        <label className="flex items-center gap-3 [font:var(--text-small)] text-ink">
          <input
            type="checkbox"
            name="rememberDevice"
            checked={rememberDevice}
            onChange={(event) => {
              setRememberDevice(event.currentTarget.checked)
              saveRememberDevice(event.currentTarget.checked)
            }}
            className="size-5 shrink-0 accent-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
          />
          Recordar este dispositivo
        </label>

        <button type="submit" className={QUIET_BUTTON}>
          <MailIcon />
          Enviar enlace mágico
        </button>
      </form>
    </>
  )
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <path d="M6 6 L18 18 M18 6 L6 18" />
    </svg>
  )
}

// A refusal is told in a toast over the page, never by swapping the view: the visitor
// stays on the form and can try again. It closes by itself, or with its button.
export function Toast({ message, onClosed }: { message: string; onClosed: () => void }) {
  const [leaving, setLeaving] = useState(false)
  const exitTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // It leaves with an animation, then is removed; without motion it is removed at once.
  const dismiss = () => {
    if (leaving) return
    if (!canAnimate()) {
      onClosed()
      return
    }
    setLeaving(true)
    exitTimer.current = setTimeout(onClosed, TOAST_EXIT_MS)
  }
  const autoDismiss = useEffectEvent(dismiss)

  useEffect(() => {
    const timer = setTimeout(autoDismiss, TOAST_MS)
    return () => {
      clearTimeout(timer)
      clearTimeout(exitTimer.current)
    }
  }, [])

  return (
    <div
      role="alert"
      data-toast
      data-leaving={leaving ? '' : undefined}
      className="fixed inset-x-4 bottom-4 mx-auto flex max-w-[var(--form-max-width)] items-start gap-3 border-[length:var(--line-hair)] border-vino bg-paper p-4 text-ink shadow-block [font:var(--text-body)]"
    >
      <p className="flex-1">{message}</p>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={dismiss}
        className={`${TEXT_ACTION} -m-2 shrink-0 p-2`}
      >
        <CloseIcon />
      </button>
    </div>
  )
}

// The shell every sign-in screen shares: the brand artwork beside the form column, with the
// theme toggle above the screen's own panel. The PIN screen uses it too.
export function AuthShell({
  hideToggle = false,
  children,
}: {
  hideToggle?: boolean
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-paper font-body text-ink xl:h-dvh xl:flex-row">
      {/* Compact layout (below xl): the artwork view on top, the form below it.
          From xl up they sit side by side, and the artwork column keeps the
          artwork's own frame (918.4109 x 900.4559) so the figures always fill it
          at their natural scale instead of leaving a gap on the right. */}
      <section className="flex h-[var(--artwork-view-height)] flex-row overflow-hidden xl:h-full xl:min-w-0 xl:flex-none">
        <BrandBand />
        <div className="relative min-h-0 flex-1 overflow-hidden [container-type:size] xl:aspect-[918.4109/900.4559] xl:h-full xl:min-w-0 xl:flex-none xl:max-w-[var(--artwork-column-max)]">
          <LoginArtwork />
        </div>
      </section>

      <section className="flex flex-1 flex-col justify-center gap-8 overflow-x-clip bg-paper-deep px-4 py-8 xl:py-10">
        <div className="mx-auto flex w-full max-w-[var(--form-max-width)] flex-col gap-6">
          <div className={hideToggle ? 'hidden' : 'flex flex-col'}>
            <ThemeToggle />
          </div>
          {children}
        </div>
      </section>
    </main>
  )
}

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
      landing.current = pinIntent.current ? PIN_NEW_ROUTE : homeFor(outcome.session.staff.role)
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
        landing.current = pinIntent.current ? PIN_NEW_ROUTE : homeFor(session.staff.role)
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
