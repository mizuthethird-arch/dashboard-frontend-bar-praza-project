import { useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { createRequestKeys } from '../../../shared/api/service-call'
import { CHECK, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DialogFoot, DialogHead, TeamDialog } from '../team/TeamDialog'
import { fromMadridLocal } from '../timeclock/format'
import { SOURCES, ZONES } from './reservation-text'
import { createReservation, type NewReservation, type Zone } from './reservations-api'

const PHONE = /^\+?[0-9 ]{9,20}$/
const TIME = /^\d{2}:\d{2}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/
const MAX_PEOPLE = 60
const ORIGINS = ['phone', 'whatsapp', 'walk_in'] as const

/** Writes down a reservation made by phone, WhatsApp or at the bar. It starts confirmed. */
export function NewReservationDialog({
  date,
  onSaved,
  onClose,
}: {
  date: string
  onSaved: (day: string) => void
  onClose: () => void
}) {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    people: '2',
    day: date,
    time: '21:00',
    table: '',
    note: '',
  })
  const [zone, setZone] = useState<Zone>('any')
  const [source, setSource] = useState<NewReservation['source']>('phone')
  const [notify, setNotify] = useState(false)
  const [keys] = useState(createRequestKeys)
  const { saving, status, run, refuse } = useSave()

  const field = (
    name: keyof typeof form,
    label: string,
    props: InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className={LABEL}>
      {label}
      <input
        {...props}
        value={form[name]}
        onChange={(event) => setForm({ ...form, [name]: event.target.value })}
        className={INPUT}
      />
    </label>
  )

  const save = (event: FormEvent) => {
    event.preventDefault()
    const name = form.name.trim()
    const phone = form.phone.trim()
    const people = Number(form.people)
    const table = form.table.trim()
    const note = form.note.trim()
    if (!name) return refuse('Escribe el nombre.')
    if (phone && !PHONE.test(phone)) return refuse('Revisa el teléfono.')
    if (notify && !phone) return refuse('Para enviar la confirmación hace falta un teléfono.')
    if (!Number.isInteger(people) || people < 1 || people > MAX_PEOPLE) {
      return refuse(`Las personas van de 1 a ${MAX_PEOPLE}.`)
    }
    if (!DAY.test(form.day) || !TIME.test(form.time)) return refuse('Elige el día y la hora.')
    const input: NewReservation = {
      name,
      party_size: people,
      starts_at: fromMadridLocal(`${form.day}T${form.time}`),
      zone,
      source,
      notify,
      ...(phone && { phone }),
      ...(table && { table_label: table }),
      ...(note && { note }),
    }
    void run(async () => {
      await createReservation(input, keys.keyFor(input))
      onSaved(form.day)
    })
  }

  return (
    <TeamDialog label="Nueva reserva" drawer onClose={onClose}>
      <DialogHead caption="Reservas" title="Nueva reserva" onClose={onClose} />
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        {field('name', 'Nombre', { maxLength: 80 })}
        <div className="grid grid-cols-2 gap-3">
          {field('phone', 'Teléfono', { type: 'tel', maxLength: 20 })}
          {field('people', 'Personas', { type: 'number', min: 1, max: MAX_PEOPLE })}
          {field('day', 'Día', { type: 'date' })}
          {field('time', 'Hora', { type: 'time' })}
          <label className={LABEL}>
            Zona
            <select
              value={zone}
              onChange={(event) => setZone(event.target.value as Zone)}
              className={INPUT}
            >
              {Object.entries(ZONES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {field('table', 'Mesa', { maxLength: 40 })}
        </div>
        <label className={LABEL}>
          Origen
          <select
            value={source}
            onChange={(event) => setSource(event.target.value as NewReservation['source'])}
            className={INPUT}
          >
            {ORIGINS.map((origin) => (
              <option key={origin} value={origin}>
                {SOURCES[origin]}
              </option>
            ))}
          </select>
        </label>
        {field('note', 'Notas', { maxLength: 300 })}
        <label className={CHECK}>
          <input
            type="checkbox"
            checked={notify}
            onChange={(event) => setNotify(event.target.checked)}
          />
          Enviar confirmación por SMS
        </label>
        {status}
        <DialogFoot>
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Guardar reserva
          </button>
        </DialogFoot>
      </form>
    </TeamDialog>
  )
}
