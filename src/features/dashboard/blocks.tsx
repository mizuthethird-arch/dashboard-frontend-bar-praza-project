import type { ReactNode } from 'react'
import { ApiError } from './api/client'
import { ACTION } from './controls'

/** A dashboard card: the hard block shadow, the sunken paper, and a heading the section is named by. */
export function Block({
  id,
  title,
  busy = false,
  className = '',
  action,
  children,
}: {
  id: string
  title: string
  busy?: boolean
  className?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      aria-busy={busy}
      className={`flex min-w-0 flex-col gap-4 border-[length:var(--line-hair)] border-ink bg-paper-deep p-4 text-ink shadow-block ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="[font:var(--text-heading)]">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

/** The placeholder a card shows while its answer is on the way: the same height, no jump. */
export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="flex flex-col gap-3 motion-safe:animate-pulse" aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <span key={index} className="block h-6 bg-paper" />
      ))}
    </div>
  )
}

/** The words for a failed card. A refused card says it is not theirs to see, and offers no retry. */
function failureText(error: ApiError, forbidden: string): string {
  if (error.kind === 'forbidden') return forbidden
  if (error.kind === 'unauthorized') return 'La sesión ha caducado.'
  return 'No se pudo cargar. Inténtalo de nuevo.'
}

/** A card's failure, with its own retry. The other cards keep working. */
export function BlockFailure({
  error,
  forbidden,
  onRetry,
}: {
  error: ApiError
  forbidden: string
  onRetry: () => void
}) {
  const retry = error.kind !== 'forbidden' && error.kind !== 'unauthorized'
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="[font:var(--text-small)] text-vino">{failureText(error, forbidden)}</p>
      {retry && (
        <button
          type="button"
          onClick={onRetry}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper shadow-block`}
        >
          Reintentar
        </button>
      )}
    </div>
  )
}

/**
 * A control that is shown but not yet built. It is a native button announced as unavailable: it has
 * no action, and says why on focus or hover.
 */
export function Inactive({
  label,
  className = '',
  icon,
}: {
  label: string
  className?: string
  icon?: ReactNode
}) {
  const id = `inactive-${label.replace(/\s+/g, '-').toLowerCase()}`
  return (
    <button
      type="button"
      aria-disabled="true"
      aria-describedby={id}
      className={`group relative inline-flex cursor-not-allowed items-center text-ink-muted ${className}`}
    >
      {icon}
      <span>{label}</span>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none absolute top-full left-0 z-[var(--z-raised)] mt-2 hidden whitespace-nowrap bg-band px-2 py-1 [font:var(--text-caption)] text-on-band group-focus-visible:block group-hover:block"
      >
        Próximamente
      </span>
    </button>
  )
}
