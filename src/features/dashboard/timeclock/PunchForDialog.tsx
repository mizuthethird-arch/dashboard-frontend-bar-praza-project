import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { TeamDialog } from '../team/TeamDialog'
import { NEEDS_REASON } from './CorrectDialog'
import { clock, type Person, type PunchKind } from './timeclock-api'

const KINDS: [PunchKind, string][] = [
  ['clock-in', 'Entrada'],
  ['clock-out', 'Salida'],
]
const CONFLICT: Record<PunchKind, string> = {
  'clock-in': 'Esta persona ya tiene la entrada fichada.',
  'clock-out': 'Esta persona no tiene una entrada abierta.',
}

/** "Fichar por alguien": the owner clocks a person in or out at the current time, with a reason. */
export function PunchForDialog({
  people,
  onDone,
  onClose,
}: {
  people: Person[]
  onDone: () => void
  onClose: () => void
}) {
  const [staffId, setStaffId] = useState('')
  const [kind, setKind] = useState<PunchKind>('clock-in')
  const [reason, setReason] = useState('')
  const { saving, status, run, refuse } = useSave()

  const register = (event: FormEvent) => {
    event.preventDefault()
    if (!staffId) return refuse('Elige una persona.')
    if (reason.trim() === '') return refuse(NEEDS_REASON)
    void run(async () => {
      const outcome = await clock(kind, { staff_id: staffId, reason: reason.trim() })
      if (!outcome.ok) throw new Error(CONFLICT[kind])
      onDone()
    })
  }

  return (
    <TeamDialog label="Fichar por alguien" onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">Fichar por alguien</h2>
      <form onSubmit={register} noValidate className="flex flex-col gap-4">
        <label className={LABEL}>
          Persona
          <select
            value={staffId}
            onChange={(event) => setStaffId(event.target.value)}
            className={INPUT}
          >
            <option value="">Elige una persona</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <div role="group" aria-label="Fichaje" className="grid grid-cols-2 gap-3">
          {KINDS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => setKind(value)}
              className={kind === value ? PRIMARY : SECONDARY}
            >
              {label}
            </button>
          ))}
        </div>
        <label className={LABEL}>
          Motivo
          <input
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            className={INPUT}
          />
        </label>
        <p className="[font:var(--text-small)] text-ink-muted">
          Se registra con la hora actual, tu nombre y el motivo.
        </p>
        {status}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Registrar
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}
