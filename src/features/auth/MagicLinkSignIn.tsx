import { useState } from 'react'
import { QUIET_BUTTON, TEXT_ACTION } from './controls'
import { savedRememberDevice, saveRememberDevice } from './remember-device'
import { MAX_EMAIL_LENGTH, validateEmail } from './validation'
import { errorOf, focusField, readField, type HeadingRef } from './login-views-shared'
import { ArrowLeftIcon, MailIcon } from './LoginIcons'
import { TextField } from './TextField'

export function MagicLinkSignIn({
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
