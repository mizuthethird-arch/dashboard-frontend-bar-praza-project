import { useState } from 'react'
import { ROTA_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { Loaded } from '../Loaded'
import { shiftDate, shortDay } from '../reports/business-date'
import { SectionPage } from '../sections/SectionPage'
import { CELL, Table } from '../Table'
import { timeOf } from '../timeclock/format'
import { ShiftTabs } from '../timeclock/ShiftTabs'
import { useResource } from '../use-resource'
import { AddShiftDialog } from './AddShiftDialog'
import { loadRota, publishRota, type NewShift, type Person, type Rota } from './rota-api'
import {
  byStart,
  dayOfShift,
  daysOf,
  hoursText,
  plannedHours,
  thisWeek,
  weekLater,
  weekText,
} from './week'

const SHIFT_LOOK: Record<string, string> = {
  Cocina: 'bg-naranja text-on-naranja',
  Encargado: 'bg-ink text-paper',
}

const nameOf = (shift: NewShift, names: Map<string, string>) =>
  shift.staff_id === null ? 'Sin cubrir' : (names.get(shift.staff_id) ?? 'Ya no está en el equipo')

const timesOf = (shift: NewShift) => `${timeOf(shift.starts_at)}–${timeOf(shift.ends_at)}`

/** The people of the team and those of the published shifts, who may have left. */
function namesOf({ people, shifts }: Rota): Map<string, string> {
  const names = new Map(shifts.map((shift) => [shift.staff_id ?? '', shift.staff_name ?? '']))
  for (const person of people) names.set(person.id, person.name)
  return names
}

function ShiftCard({
  shift,
  name,
  onRemove,
}: {
  shift: NewShift
  name: string
  onRemove: () => void
}) {
  const look = shift.staff_id
    ? (SHIFT_LOOK[shift.role] ?? 'bg-paper')
    : 'border-dashed border-vino bg-paper text-vino'
  return (
    <li className={`flex flex-col gap-1 border-2 border-ink p-2 [font:var(--text-small)] ${look}`}>
      <span className="font-bold">{name}</span>
      <span className="tabular-nums">{timesOf(shift)}</span>
      <span>{shift.role}</span>
      <button
        type="button"
        aria-label={`Quitar el turno de ${name}, ${shortDay(dayOfShift(shift))} ${timesOf(shift)}`}
        onClick={onRemove}
        className="min-h-11 self-start underline"
      >
        Quitar
      </button>
    </li>
  )
}

function Hours({ shifts, people }: { shifts: NewShift[]; people: Person[] }) {
  return (
    <Block id="rota-hours" title="Horas planificadas">
      <Table label="Horas planificadas" headings={['Persona', 'Horas']}>
        {plannedHours(shifts, people).map((person) => (
          <tr key={person.id}>
            <td className={`${CELL} font-bold`}>{person.name}</td>
            <td className={`${CELL} tabular-nums`}>{hoursText(person.hours)}</td>
          </tr>
        ))}
      </Table>
    </Block>
  )
}

function Week({
  rota,
  onDraft,
  onPublished,
}: {
  rota: Rota
  onDraft: (changed: boolean) => void
  onPublished: (rota: Rota) => void
}) {
  const [draft, setDraft] = useState<NewShift[] | null>(null)
  const [adding, setAdding] = useState(false)
  const { saving, status, run } = useSave()
  const shifts: NewShift[] = draft ?? rota.shifts
  const names = namesOf(rota)
  const free = shifts.filter((shift) => shift.staff_id === null).length

  const change = (next: NewShift[] | null) => {
    setDraft(next)
    onDraft(next !== null)
  }
  const copy = () =>
    run(async () => change(weekLater((await loadRota(shiftDate(rota.week, -7))).shifts)))
  const publish = () =>
    run(async () => {
      const body = shifts.map(({ staff_id, role, starts_at, ends_at }) => ({
        staff_id,
        role,
        starts_at,
        ends_at,
      }))
      onPublished(await publishRota(rota.week, body))
      change(null)
    }, 'Cuadrante publicado. El equipo lo ve en «Mi jornada» y en su calendario.')

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setAdding(true)} className={SECONDARY}>
          Añadir turno
        </button>
        <button type="button" disabled={saving} onClick={() => void copy()} className={SECONDARY}>
          Copiar semana anterior
        </button>
        <button
          type="button"
          disabled={saving || draft === null}
          onClick={() => void publish()}
          className={PRIMARY}
        >
          Publicar cuadrante
        </button>
      </div>
      {draft && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-ink bg-paper-deep p-3">
          <p>Borrador sin publicar. Publícalo o descártalo para cambiar de semana.</p>
          <button type="button" onClick={() => change(null)} className={SECONDARY}>
            Descartar cambios
          </button>
        </div>
      )}
      {status}
      {free > 0 && (
        <p className="text-vino">
          {free === 1 ? 'Hay 1 turno sin cubrir.' : `Hay ${free} turnos sin cubrir.`}
        </p>
      )}
      {shifts.length === 0 && (
        <p>No hay turnos esta semana. Añade el primero o copia la semana anterior.</p>
      )}
      <div className="grid shrink-0 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {daysOf(rota.week).map((day) => (
          <section key={day} aria-label={shortDay(day)} className="border-2 border-ink">
            <h2 className="border-b-2 border-ink bg-paper-deep p-2 [font:var(--text-price)]">
              {shortDay(day)}
            </h2>
            <ul className="flex flex-col gap-2 p-2">
              {shifts
                .filter((shift) => dayOfShift(shift) === day)
                .sort(byStart)
                .map((shift, index) => (
                  <ShiftCard
                    key={`${shift.starts_at}-${shift.staff_id}-${index}`}
                    shift={shift}
                    name={nameOf(shift, names)}
                    onRemove={() => change(shifts.filter((other) => other !== shift))}
                  />
                ))}
            </ul>
          </section>
        ))}
      </div>
      <Hours shifts={shifts} people={rota.people} />
      {adding && (
        <AddShiftDialog
          week={rota.week}
          people={rota.people}
          onAdd={(shift) => {
            change([...shifts, shift])
            setAdding(false)
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  )
}

function Rotas() {
  const [week, setWeek] = useState(thisWeek)
  const [isDraft, setIsDraft] = useState(false)
  const resource = useResource(() => loadRota(week), week)

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={isDraft}
          onClick={() => setWeek(shiftDate(week, -7))}
          className={SECONDARY}
        >
          Semana anterior
        </button>
        <p className="[font:var(--text-subheading)]">{weekText(week)}</p>
        <button
          type="button"
          disabled={isDraft}
          onClick={() => setWeek(shiftDate(week, 7))}
          className={SECONDARY}
        >
          Semana siguiente
        </button>
      </div>
      <Loaded resource={resource} forbidden="No tienes permiso para ver el cuadrante.">
        {(rota) => (
          <Week key={rota.week} rota={rota} onDraft={setIsDraft} onPublished={resource.update} />
        )}
      </Loaded>
    </>
  )
}

/** "Cuadrante": who works each day of a week. The team sees it once it is published. */
export function RotaPage() {
  return (
    <SectionPage
      route={ROTA_ROUTE}
      needs="schedule.manage"
      tabs={<ShiftTabs current={ROTA_ROUTE} />}
      caption="Turnos · quién trabaja cada día"
      title="Cuadrante"
    >
      <Rotas />
    </SectionPage>
  )
}
