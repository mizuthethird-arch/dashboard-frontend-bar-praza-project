import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { TeamDialog } from '../team/TeamDialog'

/** Asks why a dish that is already in the kitchen is taken off the bill. */
export function VoidLineDialog({
  name,
  onConfirm,
  onClose,
}: {
  name: string
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const title = `Anular ${name}`
  const confirm = (event: FormEvent) => {
    event.preventDefault()
    onConfirm(reason.trim())
  }

  return (
    <TeamDialog label={title} onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">{title}</h2>
      <p>El plato ya está en cocina. Sale de la cuenta y queda anotado quién lo anuló.</p>
      <form onSubmit={confirm} className="flex flex-col gap-4">
        <label className={LABEL}>
          Motivo
          <input
            value={reason}
            maxLength={200}
            onChange={(event) => setReason(event.target.value)}
            className={INPUT}
          />
        </label>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Volver
          </button>
          <button type="submit" disabled={reason.trim() === ''} className={PRIMARY}>
            Anular plato
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}
