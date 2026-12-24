import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { shortDay } from '../reports/business-date'
import { TeamDialog } from '../team/TeamDialog'
import type { NewShift, Person } from './rota-api'
import { daysOf, ROLES, shiftTimes } from './week'

const TIME = /^\d{2}:\d{2}$/

/** Asks who works, which day, as what and from when to when. */
export function AddShiftDialog({
  week,
  people,
  onAdd,
  onClose,
}: {
  week: string
  people: Person[]
  onAdd: (shift: NewShift) => void
  onClose: () => void
}) {
  const [staffId, setStaffId] = useState('')
  const [day, setDay] = useState(week)
  const [role, setRole] = useState<string>(ROLES[0])
  const [from, setFrom] = useState('12:00')
  const [to, setTo] = useState('16:00')
  const [failure, setFailure] = useState('')

  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!TIME.test(from) || !TIME.test(to)) return setFailure('Escribe a qué hora empieza y acaba.')
    if (from === to) return setFailure('El turno tiene que acabar a otra hora.')
    onAdd({ staff_id: staffId || null, role, ...shiftTimes(day, from, to) })
  }

  return (
    <TeamDialog label="Añadir turno" onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">Añadir turno</h2>
      <form onSubmit={add} noValidate className="flex flex-col gap-4">
        <label className={LABEL}>
          Persona
          <select
            value={staffId}
            onChange={(event) => setStaffId(event.target.value)}
            className={INPUT}
          >
            <option value="">Sin asignar (turno libre)</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Día
          <select value={day} onChange={(event) => setDay(event.target.value)} className={INPUT}>
            {daysOf(week).map((date) => (
              <option key={date} value={date}>
                {shortDay(date)}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Rol
          <select value={role} onChange={(event) => setRole(event.target.value)} className={INPUT}>
            {ROLES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={LABEL}>
            Empieza
            <input
              type="time"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className={INPUT}
            />
          </label>
          <label className={LABEL}>
            Acaba
            <input
              type="time"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className={INPUT}
            />
          </label>
        </div>
        {failure && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            {failure}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" className={PRIMARY}>
            Añadir
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}
