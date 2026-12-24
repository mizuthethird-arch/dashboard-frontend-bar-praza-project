import { useState, type FormEvent } from 'react'
import { whenLabel } from '../content/format'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DialogFoot, DialogHead, TeamDialog } from '../team/TeamDialog'
import { fromMadridLocal, madridLocal, timeOf } from '../timeclock/format'
import { peopleText, placeText, SOURCES, stepsOf } from './reservation-text'
import { changeReservation, type Reservation, type ReservationPatch } from './reservations-api'

/** One reservation: its details, the steps it can take, and the change of table or time. */
export function ReservationDialog({
  reservation,
  onChanged,
  onClose,
}: {
  reservation: Reservation
  onChanged: () => void
  onClose: () => void
}) {
  const startsAt = madridLocal(reservation.starts_at)
  const [table, setTable] = useState(reservation.table_label ?? '')
  const [when, setWhen] = useState(startsAt)
  const [editing, setEditing] = useState(false)
  const { saving, status, run, refuse } = useSave()
  const steps = stepsOf(reservation)
  const title = `${reservation.name} · ${peopleText(reservation.party_size)} · ${timeOf(reservation.starts_at)}`
  const details = [
    ['Mesa', placeText(reservation)],
    ['Origen', `${SOURCES[reservation.source]} · ${whenLabel(reservation.created_at)}`],
    ['Teléfono', reservation.phone ?? '—'],
    ['Notas', reservation.note ?? '—'],
  ]

  const change = (patch: ReservationPatch) =>
    void run(async () => {
      await changeReservation(reservation.id, patch)
      onChanged()
    })
  const saveEdit = (event: FormEvent) => {
    event.preventDefault()
    if (!when) return refuse('Elige el día y la hora.')
    change({
      table_label: table.trim() || null,
      ...(when !== startsAt && { starts_at: fromMadridLocal(when) }),
    })
  }

  return (
    <TeamDialog label={title} onClose={onClose}>
      <DialogHead caption="Acciones" title={title} onClose={onClose} />
      <dl className="flex flex-col">
        {details.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4 border-b border-ink py-2">
            <dt className="text-ink-muted">{name}</dt>
            <dd className="min-w-0 text-right break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {steps.map((step, index) => (
        <button
          key={step.status}
          type="button"
          disabled={saving}
          onClick={() => change({ status: step.status })}
          className={index === 0 ? PRIMARY : SECONDARY}
        >
          {step.label}
        </button>
      ))}
      {steps.length > 0 && !editing && (
        <button type="button" onClick={() => setEditing(true)} className={SECONDARY}>
          Cambiar mesa u hora
        </button>
      )}
      {editing && (
        <form onSubmit={saveEdit} noValidate className="flex flex-col gap-3">
          <label className={LABEL}>
            Mesa
            <input
              value={table}
              maxLength={40}
              onChange={(event) => setTable(event.target.value)}
              className={INPUT}
            />
          </label>
          <label className={LABEL}>
            Día y hora
            <input
              type="datetime-local"
              value={when}
              onChange={(event) => setWhen(event.target.value)}
              className={INPUT}
            />
          </label>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Guardar cambio
          </button>
        </form>
      )}
      {status}
      <DialogFoot>
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cerrar
        </button>
      </DialogFoot>
    </TeamDialog>
  )
}
