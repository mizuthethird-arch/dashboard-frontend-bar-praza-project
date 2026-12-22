import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { TeamDialog } from '../team/TeamDialog'
import { dayOf, fromMadridLocal, madridLocal } from './format'
import { correct, type TimeEntry } from './timeclock-api'

export const NEEDS_REASON = 'Escribe el motivo: queda en el historial para inspección.'

/** Corrects the times of an entry. Only the times that changed are sent, with the reason. */
export function CorrectDialog({
  entry,
  onDone,
  onClose,
}: {
  entry: TimeEntry
  onDone: () => void
  onClose: () => void
}) {
  const firstIn = madridLocal(entry.clock_in_at)
  const firstOut = entry.clock_out_at ? madridLocal(entry.clock_out_at) : ''
  const [clockIn, setClockIn] = useState(firstIn)
  const [clockOut, setClockOut] = useState(firstOut)
  const [reason, setReason] = useState('')
  const { saving, status, run, refuse } = useSave()

  const save = (event: FormEvent) => {
    event.preventDefault()
    const times = {
      ...(clockIn && clockIn !== firstIn && { clock_in_at: fromMadridLocal(clockIn) }),
      ...(clockOut && clockOut !== firstOut && { clock_out_at: fromMadridLocal(clockOut) }),
    }
    if (reason.trim() === '') return refuse(NEEDS_REASON)
    if (Object.keys(times).length === 0) return refuse('Cambia la entrada o la salida.')
    void run(async () => {
      await correct(entry.id, { ...times, reason: reason.trim() })
      onDone()
    })
  }

  return (
    <TeamDialog label="Corregir registro" onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">Corregir registro</h2>
      <p>{`${entry.staff_name} · ${dayOf(entry.clock_in_at)}`}</p>
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <label className={LABEL}>
          Entrada
          <input
            type="datetime-local"
            value={clockIn}
            onChange={(event) => setClockIn(event.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Salida
          <input
            type="datetime-local"
            value={clockOut}
            onChange={(event) => setClockOut(event.target.value)}
            className={INPUT}
          />
        </label>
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
          El registro original se conserva; la corrección guarda quién, cuándo y por qué.
        </p>
        {status}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Guardar corrección
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}
