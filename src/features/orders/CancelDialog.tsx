import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useExitMotion } from '../dashboard/exit-motion'
import { keepFocusInside } from '../dashboard/focus-trap'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../dashboard/hours/parts'

const REASON_MAX = 200

/**
 * Asks why an order is cancelled. The reason is required; while the cancel is in flight the
 * confirm button is disabled. Escape and "Volver" close it without sending.
 */
export function CancelDialog({
  number,
  busy,
  failed,
  onConfirm,
  onClose,
}: {
  number: string
  busy: boolean
  failed: boolean
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const titleId = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const [reason, setReason] = useState('')
  const { leaving, exit } = useExitMotion(onClose)
  const ready = reason.trim() !== '' && !busy

  useEffect(() => {
    field.current?.focus()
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
        className="flex w-full max-w-md flex-col gap-4 border-[length:var(--line-hair)] border-ink bg-paper p-6 text-ink shadow-block"
      >
        <h2 id={titleId} className="[font:var(--text-heading)]">
          Cancelar el pedido {number}
        </h2>
        <p className="[font:var(--text-small)]">
          Se libera la hora de recogida y se avisa al cliente.
        </p>
        <label className={LABEL}>
          Motivo
          <textarea
            ref={field}
            value={reason}
            maxLength={REASON_MAX}
            rows={3}
            onChange={(change) => setReason(change.target.value)}
            className={INPUT}
          />
        </label>
        {failed && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            No se pudo cancelar el pedido. Inténtalo de nuevo.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!ready}
            onClick={() => onConfirm(reason.trim())}
            className={PRIMARY}
          >
            Confirmar cancelación
          </button>
          <button type="button" onClick={exit} className={SECONDARY}>
            Volver
          </button>
        </div>
      </div>
    </div>
  )
}
