import type { RefObject } from 'react'
import { TextField } from './LoginPage'
import { PRIMARY_BUTTON } from './controls'
import { INVITE_MAX_PASSWORD_LENGTH, INVITE_MIN_PASSWORD_LENGTH } from './invite-accept'
import { PinBoxes, PinKeypad } from './pin-keys'
import { NO_ACCESS_MESSAGE } from './magic-link'

// The screens of the invitation route. Each one owns its heading, which the route focuses when the
// screen changes, so a screen reader announces the step.

export type HeadingRef = RefObject<HTMLHeadingElement | null>

const STEP_CLASS = 'border-[length:var(--line-hair)] border-ink px-3 py-1 [font:var(--text-small)]'

function StepList({ current }: { current: 1 | 2 }) {
  return (
    <ol aria-label="Pasos" className="flex gap-2">
      <li
        aria-current={current === 1 ? 'step' : undefined}
        className={`${STEP_CLASS} ${current === 1 ? 'bg-action text-action-text' : 'text-ink-muted'}`}
      >
        1 · Contraseña
      </li>
      <li
        aria-current={current === 2 ? 'step' : undefined}
        className={`${STEP_CLASS} ${current === 2 ? 'bg-action text-action-text' : 'text-ink-muted'}`}
      >
        2 · PIN
      </li>
    </ol>
  )
}

export function PasswordStep({
  headingRef,
  error,
  reasons,
  onSubmit,
  onEdit,
}: {
  headingRef: HeadingRef
  error?: string
  reasons: string[]
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  onEdit: () => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <StepList current={1} />
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Crea tu contraseña
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          Entre {INVITE_MIN_PASSWORD_LENGTH} y {INVITE_MAX_PASSWORD_LENGTH} caracteres.
        </p>
      </div>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          id="invite-password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Tu contraseña"
          label="Contraseña nueva"
          maxLength={INVITE_MAX_PASSWORD_LENGTH}
          revealable
          error={error}
          invalid={Boolean(error) || reasons.length > 0}
          onEdit={onEdit}
        />
        {reasons.length > 0 && (
          <ul role="alert" className="-mt-2 flex flex-col gap-1 [font:var(--text-small)] text-vino">
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}
        <button type="submit" className={PRIMARY_BUTTON}>
          Continuar
        </button>
      </form>
    </div>
  )
}

export function PinStep({
  headingRef,
  filled,
  reasons,
  pending,
  onKey,
}: {
  headingRef: HeadingRef
  filled: number
  reasons: string[]
  pending: boolean
  onKey: (key: string) => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <StepList current={2} />
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Elige tu PIN
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          4 dígitos para entrar rápido en la tablet de la barra. Evita 1234 o tu año de nacimiento.
        </p>
      </div>
      <PinBoxes filled={filled} invalid={reasons.length > 0} busy={pending} />
      {reasons.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-center font-semibold text-vino">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      <PinKeypad disabled={pending} onKey={onKey} />
    </div>
  )
}

export function SuccessStep({
  headingRef,
  name,
  onEnter,
}: {
  headingRef: HeadingRef
  name: string
  onEnter: () => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Todo listo, {name}
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          Tu cuenta está activa. Ya puedes entrar en la consola con tu PIN.
        </p>
      </div>
      <button type="button" onClick={onEnter} className={PRIMARY_BUTTON}>
        Entrar
      </button>
    </div>
  )
}

export type ClosedScreen = 'expired' | 'invalid' | 'no-access'

const CLOSED_TITLES: Record<ClosedScreen, string> = {
  expired: 'La invitación ha caducado',
  invalid: 'Enlace no válido.',
  'no-access': NO_ACCESS_MESSAGE,
}

// A link that cannot be used. An expired invitation only asks for a new one; the others go back to sign-in.
export function ClosedStep({
  headingRef,
  screen,
  onBack,
}: {
  headingRef: HeadingRef
  screen: ClosedScreen
  onBack: () => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          {CLOSED_TITLES[screen]}
        </h1>
        {screen === 'expired' && (
          <p className="[font:var(--text-body)] text-ink-muted">
            Las invitaciones duran 48 horas. Pide a tu responsable que te envíe otra.
          </p>
        )}
      </div>
      {screen !== 'expired' && (
        <button type="button" onClick={onBack} className={PRIMARY_BUTTON}>
          Volver al inicio de sesión
        </button>
      )}
    </div>
  )
}
