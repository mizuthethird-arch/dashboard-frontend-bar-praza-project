import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useExitMotion } from '../exit-motion'
import { keepFocusInside } from '../focus-trap'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'

const NOTE_MAX = 300

/** Asks for an optional note before a data request is closed as attended or rejected. */
export function CloseRequestDialog({
  title,
  busy,
  failed,
  onConfirm,
  onClose,
}: {
  title: string
  busy: boolean
  failed: boolean
  onConfirm: (note: string) => void
  onClose: () => void
}) {
  const titleId = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const [note, setNote] = useState('')
  const { leaving, exit } = useExitMotion(onClose)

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
          {title}
        </h2>
        <label className={LABEL}>
          Nota
          <textarea
            ref={field}
            value={note}
            maxLength={NOTE_MAX}
            rows={3}
            onChange={(change) => setNote(change.target.value)}
            className={INPUT}
          />
        </label>
        {failed && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            No se pudo guardar. Inténtalo de nuevo.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy} onClick={() => onConfirm(note)} className={PRIMARY}>
            Confirmar
          </button>
          <button type="button" onClick={exit} className={SECONDARY}>
            Volver
          </button>
        </div>
      </div>
    </div>
  )
}
