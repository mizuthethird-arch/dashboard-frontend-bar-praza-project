import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import { CONTROL } from '../auth/controls'
import { useExitMotion } from './exit-motion'
import { keepFocusInside } from './focus-trap'
import type { Duration } from './api/contracts'

const OPTIONS: readonly { duration: Duration; label: string }[] = [
  { duration: '15m', label: '15 min' },
  { duration: '30m', label: '30 min' },
  { duration: 'rest_of_day', label: 'Resto del día' },
]

/**
 * Asks how long to pause online orders. One option is sent at a time: while a choice is in flight
 * the others are disabled. Escape closes it; a failed choice keeps it open with the reason.
 */
export function PauseDialog({
  busy,
  failed,
  onChoose,
  onClose,
}: {
  busy: boolean
  failed: boolean
  onChoose: (duration: Duration) => void
  onClose: () => void
}) {
  const titleId = useId()
  const first = useRef<HTMLButtonElement>(null)
  const { leaving, exit } = useExitMotion(onClose)

  useEffect(() => {
    first.current?.focus()
  }, [])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') exit()
    else keepFocusInside(event)
  }

  return (
    <div
      data-motion="backdrop"
      data-leaving={leaving || undefined}
      className="fixed inset-0 z-[var(--z-dialog)] flex items-end justify-center bg-band/60 p-4 sm:items-center"
    >
      <div
        data-motion="modal"
        data-leaving={leaving || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="flex w-full max-w-sm flex-col gap-4 border-[length:var(--line-hair)] border-ink bg-paper p-6 text-ink shadow-block"
      >
        <h2 id={titleId} className="[font:var(--text-heading)]">
          Pausar pedidos
        </h2>
        <div className="flex flex-col gap-3">
          {OPTIONS.map((option, index) => (
            <button
              key={option.duration}
              ref={index === 0 ? first : undefined}
              type="button"
              aria-disabled={busy}
              onClick={() => {
                if (!busy) onChoose(option.duration)
              }}
              className={`${CONTROL} border-[length:var(--line-hair)] border-ink bg-paper shadow-block aria-disabled:pointer-events-none aria-disabled:opacity-40`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={exit}
          className="min-h-11 [font:var(--text-price)] underline underline-offset-2"
        >
          Cancelar
        </button>
        {failed && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            No se pudo pausar los pedidos. Inténtalo de nuevo.
          </p>
        )}
      </div>
    </div>
  )
}
