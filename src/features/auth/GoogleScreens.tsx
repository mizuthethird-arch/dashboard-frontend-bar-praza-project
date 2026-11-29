import type { RefObject } from 'react'
import { GoogleIcon } from './GoogleIcon'
import { PRIMARY_BUTTON, QUIET_BUTTON, TEXT_ACTION } from './controls'
import { GOOGLE_NO_ACCESS_MESSAGE } from './google-callback'
import { SpinnerIcon } from './SpinnerIcon'

type HeadingRef = RefObject<HTMLHeadingElement | null>

/** A screen's heading. It takes focus when a failure or cancelled screen appears. */
function Heading({ headingRef, children }: { headingRef: HeadingRef; children: string }) {
  return (
    <h1
      ref={headingRef}
      tabIndex={-1}
      className="text-center [font:var(--text-heading)] outline-none"
    >
      {children}
    </h1>
  )
}

/** The spinner with the label its screen reads out. */
function Waiting({ label, text }: { label: string; text: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4 text-ink">
      <span role="img" aria-label={label}>
        <SpinnerIcon />
      </span>
      <p className="text-ink-muted [font:var(--text-body)]">{text}</p>
    </div>
  )
}

/** The note that tells a refused or failed sign-in, announced as soon as it appears. */
function AlertNote({ body }: { body: string }) {
  return (
    <div
      role="alert"
      className="flex w-full flex-col gap-1 border-[length:var(--line-hair)] border-ink bg-vino px-4 py-3 text-paper [font:var(--text-small)]"
    >
      <strong>No hemos podido entrar</strong>
      <p>{body}</p>
    </div>
  )
}

/** Shown while the browser leaves for Google. */
export function GoogleLeaving({ headingRef }: { headingRef: HeadingRef }) {
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-col gap-2 text-center">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          Te llevamos a Google
        </h1>
        <p className="text-ink-muted [font:var(--text-body)]">
          Elige tu cuenta de Google del equipo. Volverás aquí automáticamente.
        </p>
      </div>
      <Waiting label="Abriendo Google" text="Abriendo Google…" />
    </div>
  )
}

/** Shown while the code is exchanged for the session. */
export function GoogleReturning({ headingRef }: { headingRef: HeadingRef }) {
  return (
    <>
      <div className="flex flex-col gap-2 text-center">
        <Heading headingRef={headingRef}>Volviendo de Google</Heading>
        <p className="text-ink-muted [font:var(--text-body)]">
          Comprobamos que tu cuenta pertenece al equipo de Bar Praza.
        </p>
      </div>
      <Waiting label="Comprobando cuenta" text="Comprobando tu cuenta…" />
    </>
  )
}

/** Shown when the account is not on the team. */
export function GoogleNoAccess({
  headingRef,
  onRetry,
  onEmail,
}: {
  headingRef: HeadingRef
  onRetry: () => void
  onEmail: () => void
}) {
  return (
    <>
      <Heading headingRef={headingRef}>{GOOGLE_NO_ACCESS_MESSAGE}</Heading>
      <AlertNote body="Pide a tu responsable que te invite con esta cuenta, o entra con tu correo del equipo." />
      <div className="flex w-full flex-col gap-4">
        <button type="button" onClick={onRetry} className={QUIET_BUTTON}>
          <GoogleIcon />
          Probar con otra cuenta de Google
        </button>
        <button type="button" onClick={onEmail} className={PRIMARY_BUTTON}>
          Entrar con correo
        </button>
      </div>
    </>
  )
}

/** Shown for the other refusals and failures, with their fixed copy. */
export function GoogleFailed({
  headingRef,
  title,
  action,
  onAction,
}: {
  headingRef: HeadingRef
  title: string
  action: string
  onAction: () => void
}) {
  return (
    <>
      <Heading headingRef={headingRef}>{title}</Heading>
      <AlertNote body="Inténtalo de nuevo o entra con tu correo del equipo." />
      <button type="button" onClick={onAction} className={PRIMARY_BUTTON}>
        {action}
      </button>
    </>
  )
}

/** Shown when the visitor closes the Google window before finishing. */
export function GoogleCancelled({
  headingRef,
  onRetry,
  onOptions,
}: {
  headingRef: HeadingRef
  onRetry: () => void
  onOptions: () => void
}) {
  return (
    <>
      <div className="flex flex-col gap-2 text-center">
        <Heading headingRef={headingRef}>Acceso con Google cancelado</Heading>
        <p className="text-ink-muted [font:var(--text-body)]">
          Has cerrado la ventana de Google antes de terminar.
        </p>
      </div>
      <div className="flex w-full flex-col gap-4">
        <button type="button" onClick={onRetry} className={PRIMARY_BUTTON}>
          Volver a intentarlo
        </button>
        <button type="button" onClick={onOptions} className={`${TEXT_ACTION} self-center`}>
          Ver otras opciones
        </button>
      </div>
    </>
  )
}
