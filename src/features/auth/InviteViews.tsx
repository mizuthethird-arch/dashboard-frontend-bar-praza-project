import type { RefObject } from 'react'
import { SpinnerIcon } from './SpinnerIcon'
import { PRIMARY_BUTTON, TEXT_ACTION } from './controls'
import {
  INVITE_MAX_DISPLAY_NAME_LENGTH,
  INVITE_MAX_PASSWORD_LENGTH,
  INVITE_MIN_PASSWORD_LENGTH,
} from './invite-accept'
import { formatInviteDay, formatInviteDayTime } from './invite-dates'
import type { InviteDetails } from './invite-details'
import { PinBoxes, PinKeypad } from './pin-keys'
import { NO_ACCESS_MESSAGE } from './magic-link'
import { FIELD } from './login-views-shared'
import { TextField } from './TextField'

export type HeadingRef = RefObject<HTMLHeadingElement | null>

const STEP_CLASS = 'border-[length:var(--line-hair)] border-ink px-3 py-1 [font:var(--text-small)]'
const STEP_LABELS = ['1 · Tu nombre', '2 · Contraseña', '3 · PIN'] as const

// A step already done is olive, the step on screen is the action colour, the rest are muted.
function stepClass(step: number, current: number): string {
  if (step === current) return 'bg-action text-action-text'
  if (step < current) return 'bg-olive text-paper'
  return 'text-ink-muted'
}

function StepList({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Pasos" className="flex gap-2">
      {STEP_LABELS.map((label, index) => {
        const step = index + 1
        return (
          <li
            key={label}
            aria-current={step === current ? 'step' : undefined}
            className={`${STEP_CLASS} ${stepClass(step, current)}`}
          >
            {label}
          </li>
        )
      })}
    </ol>
  )
}

// The inviter is named when the invitation says who sent it; otherwise the sentence says so.
function inviteLead(inviter: string | null): string {
  return inviter === null ? 'Te han invitado' : `${inviter} te ha invitado`
}

function invitationHeadline(inviter: string | null): string {
  return inviter === null ? 'Invitación a Bar Praza' : `Invitación de ${inviter}`
}

export function LoadingStep() {
  return (
    <div role="status" className="flex items-center gap-3 [font:var(--text-body)] text-ink-muted">
      <SpinnerIcon className="size-6" />
      Cargando la invitación…
    </div>
  )
}

export function NameStep({
  headingRef,
  details,
  error,
  onSubmit,
  onEdit,
}: {
  headingRef: HeadingRef
  details: InviteDetails
  error?: string
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  onEdit: () => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <StepList current={1} />
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Bienvenida al equipo
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          {inviteLead(details.invitedByName)} a <b>Bar Praza</b> como <b>{details.roleName}</b>. La
          invitación caduca el <b>{formatInviteDayTime(details.expiresAt)}</b> (48 h).
        </p>
      </div>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          id="invite-name"
          name="name"
          type="text"
          autoComplete="name"
          placeholder="Nombre y apellido"
          label="Tu nombre (lo verán tus compañeros)"
          maxLength={INVITE_MAX_DISPLAY_NAME_LENGTH}
          defaultValue={details.displayName}
          error={error}
          onEdit={onEdit}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor="invite-email" className="[font:var(--text-price)]">
            Correo
          </label>
          <input
            id="invite-email"
            type="email"
            value={details.email}
            disabled
            className={`${FIELD} disabled:opacity-60`}
          />
        </div>
        <button type="submit" className={PRIMARY_BUTTON}>
          Continuar
        </button>
      </form>
    </div>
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
      <StepList current={2} />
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
      <StepList current={3} />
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

// Shown for an expired invitation and for one already used: both ask for a new invitation.
export function ExpiredStep({
  headingRef,
  details,
}: {
  headingRef: HeadingRef
  details: InviteDetails
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          La invitación ha caducado
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          Las invitaciones duran 48 horas. Pide a tu responsable que te envíe otra.
        </p>
      </div>
      <div
        role="status"
        className="flex flex-col gap-1 border-[length:var(--line-hair)] border-ink px-4 py-3 [font:var(--text-small)]"
      >
        <b>{invitationHeadline(details.invitedByName)}</b>
        <p>
          {`Enviada el ${formatInviteDayTime(details.sentAt)}. Caducó el ${formatInviteDay(details.expiresAt)}.`}
        </p>
      </div>
    </div>
  )
}

// A link or a request that could not be answered: the fixed message, and a way to try again.
export function UnavailableStep({
  headingRef,
  message,
  onRetry,
  onBack,
}: {
  headingRef: HeadingRef
  message: string
  onRetry: () => void
  onBack: () => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
        {message}
      </h1>
      <div className="flex flex-col gap-3">
        <button type="button" onClick={onRetry} className={PRIMARY_BUTTON}>
          Intentar de nuevo
        </button>
        <button type="button" onClick={onBack} className={TEXT_ACTION}>
          Volver al inicio de sesión
        </button>
      </div>
    </div>
  )
}

export type ClosedScreen = 'invalid' | 'no-access'

const CLOSED_TITLES: Record<ClosedScreen, string> = {
  invalid: 'Enlace no válido.',
  'no-access': NO_ACCESS_MESSAGE,
}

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
      <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
        {CLOSED_TITLES[screen]}
      </h1>
      <button type="button" onClick={onBack} className={PRIMARY_BUTTON}>
        Volver al inicio de sesión
      </button>
    </div>
  )
}
