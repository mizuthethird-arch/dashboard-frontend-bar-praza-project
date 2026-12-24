import { useState } from 'react'
import { RESERVATIONS_ROUTE } from '../../auth/routes'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { Loaded } from '../Loaded'
import { shiftDate, shortDay } from '../reports/business-date'
import { SectionPage } from '../sections/SectionPage'
import { CELL, Table } from '../Table'
import { Tag } from '../Tag'
import { madridLocal, timeOf } from '../timeclock/format'
import { Tile } from '../Tile'
import { useResource, type Resource } from '../use-resource'
import { NewReservationDialog } from './NewReservationDialog'
import { placeText, SOURCES, STATUSES, stepsOf, type Step } from './reservation-text'
import { ReservationDialog } from './ReservationDialog'
import {
  changeReservation,
  loadBarEvents,
  loadDay,
  type BarEvent,
  type Reservation,
  type ReservationDay,
} from './reservations-api'
import { ReservationTabs } from './ReservationTabs'
import { WeekView } from './WeekView'

const DAYS_SHOWN = 8
const VIEWS = { list: 'Lista', week: 'Semana' } as const

type View = keyof typeof VIEWS

const dayOf = (event: BarEvent) => madridLocal(event.starts_at).slice(0, 10)

function Days({
  today,
  date,
  onChange,
}: {
  today: string
  date: string
  onChange: (date: string) => void
}) {
  const events = useResource(loadBarEvents).data ?? []
  const days = Array.from({ length: DAYS_SHOWN }, (_, index) => shiftDate(today, index))
  const labelOf = (day: string) => {
    const match = events.some((event) => event.category === 'football' && dayOf(event) === day)
    return match ? `${shortDay(day)} · partido` : shortDay(day)
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div role="group" aria-label="Día" className="flex flex-wrap gap-2">
        {days.map((day) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === date}
            onClick={() => onChange(day)}
            className={`min-h-11 border-2 border-ink px-3 [font:var(--text-body)] ${day === date ? 'bg-ink text-paper' : 'bg-paper text-ink'}`}
          >
            {labelOf(day)}
          </button>
        ))}
      </div>
      <label className={LABEL}>
        Otro día
        <input
          type="date"
          value={date}
          onChange={(event) => event.target.value && onChange(event.target.value)}
          className={INPUT}
        />
      </label>
    </div>
  )
}

function Rows({
  items,
  busy,
  onStep,
  onOpen,
}: {
  items: Reservation[]
  busy: boolean
  onStep: (reservation: Reservation, step: Step) => void
  onOpen: (reservation: Reservation) => void
}) {
  return (
    <Table
      label="Reservas del día"
      headings={['Hora', 'Nombre', 'Pers.', 'Mesa', 'Notas', 'Origen', 'Estado', '']}
    >
      {items.map((item) => {
        const step = stepsOf(item).at(0)
        return (
          <tr key={item.id}>
            <td className={`${CELL} font-bold tabular-nums`}>{timeOf(item.starts_at)}</td>
            <td className={CELL}>
              <button
                type="button"
                onClick={() => onOpen(item)}
                className="min-h-11 text-left font-bold underline"
              >
                {item.name}
              </button>
            </td>
            <td className={`${CELL} tabular-nums`}>{item.party_size}</td>
            <td className={CELL}>{placeText(item)}</td>
            <td className={CELL}>{item.note ?? '—'}</td>
            <td className={CELL}>{SOURCES[item.source]}</td>
            <td className={CELL}>
              <Tag tone={STATUSES[item.status].tone}>{STATUSES[item.status].label}</Tag>
            </td>
            <td className={CELL}>
              {step && (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`${step.label} a ${item.name}`}
                  onClick={() => onStep(item, step)}
                  className={SECONDARY}
                >
                  {step.label}
                </button>
              )}
            </td>
          </tr>
        )
      })}
    </Table>
  )
}

function Day({ day, onChanged }: { day: ReservationDay; onChanged: () => void }) {
  const [open, setOpen] = useState<Reservation | null>(null)
  const { saving, status, run } = useSave()
  const pending = `${day.pending} ${day.pending === 1 ? 'pendiente' : 'pendientes'}`

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Reservas" value={String(day.count)} note={pending} />
        <Tile label="Personas" value={String(day.people)} note={`capacidad ${day.capacity}`} />
        <Tile label="No vino (30 d)" value={`${day.no_show_pct} %`} />
        <Tile label="En lista de espera" value={String(day.waiting)} />
      </div>
      {status}
      {day.items.length === 0 ? (
        <div className="flex flex-col gap-2 border-2 border-dashed border-ink-muted p-6">
          <p className="[font:var(--text-heading)]">Sin reservas este día</p>
          <p>Las reservas de la web, WhatsApp y teléfono aparecen aquí.</p>
        </div>
      ) : (
        <Rows
          items={day.items}
          busy={saving}
          onOpen={setOpen}
          onStep={(item, step) =>
            void run(async () => {
              await changeReservation(item.id, { status: step.status })
              onChanged()
            })
          }
        />
      )}
      {open && (
        <ReservationDialog
          reservation={open}
          onChanged={() => {
            setOpen(null)
            onChanged()
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}

function ViewSwitch({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div role="group" aria-label="Vista" className="flex border-2 border-ink">
      {(['list', 'week'] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === view}
          onClick={() => onChange(option)}
          className={`min-h-11 px-4 [font:var(--text-body)] ${option === view ? 'bg-ink text-paper' : 'bg-paper text-ink'}`}
        >
          {VIEWS[option]}
        </button>
      ))}
    </div>
  )
}

const caption = (date: string, { data }: Resource<ReservationDay>) =>
  data ? `Reservas · ${shortDay(date)} · ${data.people} personas` : `Reservas · ${shortDay(date)}`

/** "Reservas": the reservations of a day, to confirm, seat or mark as not shown, and to write new ones. */
export function ReservationsPage() {
  const [today] = useState(() => madridLocal(new Date()).slice(0, 10))
  const [date, setDate] = useState(today)
  const [view, setView] = useState<View>('list')
  const [creating, setCreating] = useState(false)
  const resource = useResource(() => loadDay(date), date)
  return (
    <SectionPage
      route={RESERVATIONS_ROUTE}
      needs="reservations.manage"
      caption={view === 'week' ? 'Reservas · semana' : caption(date, resource)}
      title="Reservas"
      tabs={<ReservationTabs current={RESERVATIONS_ROUTE} />}
      action={
        <div className="flex flex-wrap items-center gap-3">
          <ViewSwitch view={view} onChange={setView} />
          <button type="button" onClick={() => setCreating(true)} className={PRIMARY}>
            Nueva reserva
          </button>
        </div>
      }
    >
      {view === 'week' ? (
        <WeekView
          date={date}
          onOpenDay={(day) => {
            setDate(day)
            setView('list')
          }}
        />
      ) : (
        <>
          <Days today={today} date={date} onChange={setDate} />
          <Loaded resource={resource} forbidden="No tienes permiso para ver las reservas.">
            {(day) => <Day key={date} day={day} onChanged={resource.reload} />}
          </Loaded>
        </>
      )}
      {creating && (
        <NewReservationDialog
          date={date}
          onSaved={(day) => {
            setCreating(false)
            setDate(day)
            setView('list')
            resource.reload()
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </SectionPage>
  )
}
