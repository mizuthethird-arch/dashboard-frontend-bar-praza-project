import { PRIMARY_BUTTON, QUIET_BUTTON, TEXT_ACTION } from './controls'
import type { HeadingRef } from './login-views-shared'
import { ArrowLeftIcon } from './LoginIcons'
import type { PasskeyState } from './passkey'

const FAILURES: Record<Exclude<PasskeyState, 'waiting'>, string> = {
  cancelled: 'Has cancelado o el tiempo se ha agotado.',
  refused: 'Esta llave no abre ninguna cuenta del equipo. Entra con tu correo.',
  unavailable: 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.',
}

/** The sign-in with a passkey: it waits for the device, or says why it did not end and what to do next. */
export function PasskeyView({
  headingRef,
  state,
  onRetry,
  onEmail,
  onBack,
}: {
  headingRef: HeadingRef
  state: PasskeyState
  onRetry: () => void
  onEmail: () => void
  onBack: () => void
}) {
  const waiting = state === 'waiting'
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
          {waiting ? 'Usa tu llave de acceso' : 'No se ha completado'}
        </h1>
        <p role="status" className="[font:var(--text-body)] text-ink-muted">
          {waiting
            ? 'Confirma con la huella, la cara o el PIN de este dispositivo. Esperando a tu dispositivo…'
            : FAILURES[state]}
        </p>
      </div>
      {!waiting && (
        <div className="flex flex-col gap-4">
          <button type="button" onClick={onRetry} className={PRIMARY_BUTTON}>
            Volver a intentarlo
          </button>
          <button type="button" onClick={onEmail} className={QUIET_BUTTON}>
            Entrar con correo
          </button>
        </div>
      )}
    </>
  )
}
