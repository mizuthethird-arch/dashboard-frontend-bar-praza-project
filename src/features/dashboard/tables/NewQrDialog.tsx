import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import { keepFocusInside } from '../focus-trap'
import { PRIMARY, SECONDARY } from '../hours/parts'

/** Asks before new codes are created, because the printed ones stop working. Cancelar has the focus. */
export function NewQrDialog({
  title,
  confirm,
  busy,
  onConfirm,
  onClose,
}: {
  title: string
  confirm: string
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const titleId = useId()
  const cancel = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const opener = document.activeElement
    cancel.current?.focus()
    return () => {
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [])

  const close = () => {
    if (!busy) onClose()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') close()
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
          {title}
        </h2>
        <p className="[font:var(--text-body)]">
          El código impreso actual deja de funcionar al momento. Un código perdido no se puede
          volver a ver, así que se crea otro y se abre la impresión. Pega el nuevo en la mesa.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            ref={cancel}
            type="button"
            aria-disabled={busy}
            onClick={close}
            className={SECONDARY}
          >
            Cancelar
          </button>
          <button
            type="button"
            aria-disabled={busy}
            onClick={() => {
              if (!busy) onConfirm()
            }}
            className={`${PRIMARY} aria-disabled:pointer-events-none aria-disabled:opacity-40`}
          >
            {confirm}
          </button>
        </div>
      </div>
    </div>
  )
}
