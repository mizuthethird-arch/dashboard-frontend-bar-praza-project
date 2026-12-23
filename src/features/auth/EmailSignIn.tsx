import { useRef, useState } from 'react'
import { type AuthOutcome } from './api'
import { PRIMARY_BUTTON, PRIMARY_REST, QUIET_BUTTON, TEXT_ACTION } from './controls'
import { GoogleIcon } from './GoogleIcon'
import { savedRememberDevice, saveRememberDevice } from './remember-device'
import {
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  validateEmail,
  validatePassword,
} from './validation'
import {
  PIN_HELP_ID,
  SECONDARY_BUTTON,
  errorOf,
  focusField,
  readField,
  type HeadingRef,
} from './login-views-shared'
import { ArrowLeftIcon, MailIcon, PinIcon } from './LoginIcons'
import { TextField } from './TextField'

export function AccessOptions({
  headingRef,
  onEmail,
  onGoogle,
  googleBusy = false,
  onPin,
  onPasskey,
}: {
  headingRef: HeadingRef
  onEmail: () => void
  // Set only when Google sign-in is configured; otherwise the Google option shows inactive.
  onGoogle?: () => Promise<void>
  // True while a Google sign-in is starting: the option reads as busy and takes no second press.
  googleBusy?: boolean
  // Set only when this browser has a remembered device; otherwise the PIN option stays off.
  onPin?: () => void
  // Set only when this browser knows passkeys.
  onPasskey?: () => void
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

        <button
          type="button"
          disabled={!onGoogle}
          aria-disabled={googleBusy}
          onClick={() => void onGoogle?.()}
          className={onGoogle ? QUIET_BUTTON : SECONDARY_BUTTON}
        >
          <GoogleIcon />
          Continuar con Google
        </button>

        {onPasskey && (
          <button type="button" onClick={onPasskey} className={QUIET_BUTTON}>
            Entrar con llave de acceso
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

export function EmailSignIn({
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
