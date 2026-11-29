import { useId, useState } from 'react'
import { ACTION } from '../controls'
import { removeMember, type Failed, type Member } from './team'
import { messageOf } from './team-format'
import { CloseButton, TeamDialog } from './TeamDialog'

const CONFIRMATION = 'ELIMINAR'

/** Asks before a person is removed. The removal stays off until the word ELIMINAR is typed exactly. */
export function RemoveMemberDialog({
  member,
  onClose,
  onRemoved,
  onSessionEnded,
}: {
  member: Member
  onClose: () => void
  onRemoved: () => void
  onSessionEnded: () => void
}) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Failed | null>(null)
  const inputId = useId()
  const confirmed = typed === CONFIRMATION

  const remove = async () => {
    setBusy(true)
    setFailure(null)
    const outcome = await removeMember(member.id)
    setBusy(false)
    if (outcome.ok) onRemoved()
    else if (outcome.error.kind === 'unauthorized') onSessionEnded()
    else setFailure(outcome)
  }

  return (
    <TeamDialog label={`¿Eliminar a ${member.name} del equipo?`} onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] text-vino uppercase">
            Acción permanente
          </p>
          <h2 className="[font:var(--text-heading)]">{`¿Eliminar a ${member.name} del equipo?`}</h2>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <p className="[font:var(--text-body)]">
        Se cierran todas sus sesiones y se desconecta de sus dispositivos. Sus pedidos, fichajes y
        registros de auditoría se conservan con su nombre.
      </p>

      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="[font:var(--text-price)]">
          Escribe ELIMINAR para confirmar
        </label>
        <input
          id={inputId}
          type="text"
          value={typed}
          placeholder={CONFIRMATION}
          autoComplete="off"
          onChange={(event) => setTyped(event.target.value)}
          className="min-h-12 border-[length:var(--line-hair)] border-ink bg-paper px-3 [font:var(--text-body)]"
        />
      </div>

      {failure && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {messageOf(failure)}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper`}
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={!confirmed || busy}
          onClick={() => void remove()}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-vino text-paper shadow-block disabled:opacity-40`}
        >
          Eliminar persona
        </button>
      </div>
    </TeamDialog>
  )
}
