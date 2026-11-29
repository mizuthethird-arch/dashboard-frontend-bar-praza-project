import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { ACTION } from '../controls'
import { keepFocusInside } from '../focus-trap'

/**
 * Asks before a device is disconnected. Cancelar has the focus, so a stray Enter sends nothing.
 * Escape closes it; a refused disconnect keeps it open with the reason.
 */
export function RevokeDialog({
  name,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  name: string
  busy: boolean
  error: ApiError | null
  onConfirm: () => void
  onClose: () => void
}) {
  const titleId = useId()
  const cancel = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancel.current?.focus()
  }, [])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') onClose()
    else keepFocusInside(event)
  }

  return (
    <div className="fixed inset-0 z-[var(--z-dialog)] flex items-end justify-center bg-band/60 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="flex w-full max-w-sm flex-col gap-4 border-[length:var(--line-hair)] border-ink bg-paper p-6 text-ink shadow-block"
      >
        <h2 id={titleId} className="[font:var(--text-heading)]">
          Desconectar dispositivo
        </h2>
        <p className="[font:var(--text-body)]">
          {`¿Desconectar «${name}»? Dejará de tener acceso a Bar Praza hasta que se vincule de nuevo.`}
        </p>
        {error && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            {error.message}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button
            ref={cancel}
            type="button"
            onClick={onClose}
            className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper`}
          >
            Cancelar
          </button>
          <button
            type="button"
            aria-disabled={busy}
            onClick={() => {
              if (!busy) onConfirm()
            }}
            className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-vino text-paper shadow-block aria-disabled:pointer-events-none aria-disabled:opacity-40`}
          >
            Desconectar
          </button>
        </div>
      </div>
    </div>
  )
}
