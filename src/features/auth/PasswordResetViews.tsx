import { useEffect, useState } from 'react'
import { PRIMARY_BUTTON, TEXT_ACTION } from './controls'
import { MAX_EMAIL_LENGTH, validateEmail } from './validation'
import {
  RESEND_COOLDOWN_SECONDS,
  RESET_SENT_MESSAGE,
  errorOf,
  focusField,
  readField,
  type HeadingRef,
} from './login-views-shared'
import { ArrowLeftIcon } from './LoginIcons'
import { TextField } from './TextField'

export function EmailRequest({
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
export function PasswordResetSent({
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
