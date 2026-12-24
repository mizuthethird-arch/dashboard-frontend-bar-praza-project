import { useState, type FormEvent } from 'react'
import type { SecondFactor } from './api'
import { PRIMARY_BUTTON, QUIET_BUTTON, TEXT_ACTION } from './controls'
import { CodeBoxes } from './LinkSent'
import { FIELD, type HeadingRef } from './login-views-shared'
import { ArrowLeftIcon } from './LoginIcons'

const RECOVERY_MIN = 9
const RECOVERY_MAX = 11

/** The second step of a sign-in: the code of the authenticator app, or one of the recovery codes. */
export function SecondFactorView({
  headingRef,
  retry,
  pending,
  onSubmit,
  onBack,
  hasApp = true,
  onPasskey,
}: {
  headingRef: HeadingRef
  retry: boolean
  pending: boolean
  onSubmit: (factor: SecondFactor) => void
  onBack: () => void
  hasApp?: boolean
  /** Given when the account has a passkey. */
  onPasskey?: () => void
}) {
  const [recovering, setRecovering] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState('')
  const typed = recoveryCode.trim()

  const recover = (event: FormEvent) => {
    event.preventDefault()
    if (typed.length >= RECOVERY_MIN && !pending) onSubmit({ recovery_code: typed })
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
          {recovering ? 'Código de recuperación' : 'Verificación en dos pasos'}
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          {recovering
            ? 'Escribe uno de los 10 códigos que guardaste. Cada código sirve una sola vez.'
            : hasApp
              ? 'Abre tu app de autenticación y escribe el código de 6 dígitos de Bar Praza.'
              : 'Confirma con la huella, la cara o el PIN de este dispositivo.'}
        </p>
      </div>
      {recovering ? (
        <form onSubmit={recover} noValidate className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 [font:var(--text-price)]">
            Código de recuperación
            <input
              value={recoveryCode}
              maxLength={RECOVERY_MAX}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(event) => setRecoveryCode(event.target.value)}
              className={FIELD}
            />
          </label>
          <button
            type="submit"
            disabled={pending || typed.length < RECOVERY_MIN}
            className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
          >
            Entrar
          </button>
          <p className="[font:var(--text-small)] text-ink-muted">
            Después, genera códigos nuevos en Seguridad.
          </p>
        </form>
      ) : (
        <>
          {hasApp && (
            <CodeBoxes
              onSubmit={(code) => onSubmit({ code })}
              pending={pending}
              retry={retry}
              submitLabel="Verificar"
            />
          )}
          {onPasskey && (
            <button
              type="button"
              onClick={onPasskey}
              disabled={pending}
              className={hasApp ? QUIET_BUTTON : PRIMARY_BUTTON}
            >
              Usar llave de acceso
            </button>
          )}
        </>
      )}
      <button
        type="button"
        onClick={() => setRecovering(!recovering)}
        className={`${TEXT_ACTION} self-center text-naranja-text underline`}
      >
        {!recovering
          ? 'Usar un código de recuperación'
          : hasApp
            ? 'Usar el código de la app'
            : 'Volver a la llave de acceso'}
      </button>
    </>
  )
}
