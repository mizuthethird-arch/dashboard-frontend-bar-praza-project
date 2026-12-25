import { useContext, useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, TIMECLOCK_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { useResource } from '../use-resource'
import { CorrectDialog } from './CorrectDialog'
import { ExportDialog } from './ExportDialog'
import {
  dayOf,
  durationText,
  minutesOf,
  monthName,
  monthsBefore,
  thisMonth,
  timeOf,
} from './format'
import { PunchForDialog } from './PunchForDialog'
import { ShiftTabs } from './ShiftTabs'
import { loadEntries, type EntryList, type Person, type TimeEntry } from './timeclock-api'
import { phoneCards } from '../phone-cards'

const CAPTION = '[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD = `border-b-2 border-ink bg-paper-deep p-3 text-left ${CAPTION}`
const HEADINGS = [
  'Persona',
  'Día',
  'Entrada',
  'Salida',
  'Total',
  'Origen',
  'Motivo de corrección',
  'Estado',
]
const FORGOTTEN_MINUTES = 16 * 60
const MONTHS_KEPT = 48

function stateOf(entry: TimeEntry): string {
  if (entry.superseded) return 'Sustituido'
  if (!entry.clock_out_at) return 'Fichado'
  return entry.corrects_id ? 'Corregido' : 'Cerrado'
}

function originOf(entry: TimeEntry): string {
  if (entry.method === 'owner') return `Panel · ${entry.edited_by_name ?? '—'}`
  return entry.method === 'pin' ? 'PIN' : 'App'
}

function totalOf(entry: TimeEntry): string {
  if (entry.clock_out_at) return durationText(minutesOf(entry))
  return entry.superseded ? '—' : `${durationText(minutesOf(entry))} en curso`
}

/** The active people and anyone with an entry in the month, by name. */
function peopleOf({ items, people }: EntryList): Person[] {
  const names = new Map(items.map((entry) => [entry.staff_id, entry.staff_name]))
  for (const person of people) names.set(person.id, person.name)
  return [...names]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <section
      aria-label={label}
      className="flex min-w-0 flex-col gap-2 border-[length:var(--line-hair)] border-ink bg-paper-deep p-4 shadow-block"
    >
      <h2 className="[font:var(--text-small)] text-ink-muted">{label}</h2>
      <p className="[font:var(--text-display-m)] tabular-nums">{value}</p>
    </section>
  )
}

function Tiles({ entries }: { entries: TimeEntry[] }) {
  const current = entries.filter((entry) => !entry.superseded)
  const open = current.filter((entry) => !entry.clock_out_at)
  const minutes = current
    .filter((entry) => entry.clock_out_at)
    .reduce((total, entry) => total + minutesOf(entry), 0)
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      <Tile label="Fichados ahora" value={open.length} />
      <Tile label="Horas del mes" value={durationText(minutes)} />
      <Tile
        label="Correcciones del mes"
        value={current.filter((entry) => entry.corrects_id).length}
      />
      <Tile
        label="Sin fichar salida"
        value={open.filter((entry) => minutesOf(entry) > FORGOTTEN_MINUTES).length}
      />
    </div>
  )
}

function EntryTable({
  entries,
  onCorrect,
}: {
  entries: TimeEntry[]
  onCorrect: (entry: TimeEntry) => void
}) {
  return (
    <div className="overflow-x-auto border-2 border-ink">
      <table
        {...phoneCards(HEADINGS)}
        aria-label="Registro de jornada"
        className="w-full min-w-[60rem] border-collapse [font:var(--text-small)]"
      >
        <thead>
          <tr>
            {HEADINGS.map((heading) => (
              <th key={heading} scope="col" className={HEAD}>
                {heading}
              </th>
            ))}
            <th scope="col" className={HEAD}>
              <span className="sr-only">Acción</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className={entry.superseded ? 'text-ink-muted' : ''}>
              <td className={`${CELL} font-bold`}>{entry.staff_name}</td>
              <td className={`${CELL} whitespace-nowrap`}>{dayOf(entry.clock_in_at)}</td>
              <td className={`${CELL} tabular-nums`}>{timeOf(entry.clock_in_at)}</td>
              <td className={`${CELL} tabular-nums`}>
                {entry.clock_out_at ? timeOf(entry.clock_out_at) : '—'}
              </td>
              <td className={`${CELL} tabular-nums`}>{totalOf(entry)}</td>
              <td className={CELL}>{originOf(entry)}</td>
              <td className={`${CELL} break-words`}>{entry.edit_reason ?? '—'}</td>
              <td className={CELL}>{stateOf(entry)}</td>
              <td className={`${CELL} text-right`}>
                {!entry.superseded && (
                  <button
                    type="button"
                    aria-label={`Corregir el registro de ${entry.staff_name}, ${dayOf(entry.clock_in_at)}`}
                    onClick={() => onCorrect(entry)}
                    className="min-h-11 border-2 border-ink px-3"
                  >
                    Corregir
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Record() {
  const [month, setMonth] = useState(thisMonth)
  const [staffId, setStaffId] = useState('')
  const [dialog, setDialog] = useState<'punch' | 'export' | TimeEntry | null>(null)
  const { data, error, reload } = useResource(() => loadEntries(month), month)

  if (error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  const people = data ? peopleOf(data) : []
  const entries = data?.items.filter((entry) => !staffId || entry.staff_id === staffId) ?? []
  const months = Array.from({ length: MONTHS_KEPT + 1 }, (_, i) => monthsBefore(thisMonth(), i))
  const close = () => setDialog(null)
  const done = () => {
    close()
    reload()
  }

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setDialog('export')} className={SECONDARY}>
          Exportar mes
        </button>
        <button type="button" onClick={() => setDialog('punch')} className={PRIMARY}>
          Fichar por alguien
        </button>
      </div>
      <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <label className={LABEL}>
          Persona
          <select
            value={staffId}
            onChange={(event) => setStaffId(event.target.value)}
            className={INPUT}
          >
            <option value="">Todas</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Mes
          <select
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className={INPUT}
          >
            {months.map((value) => (
              <option key={value} value={value}>
                {monthName(value)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <BlockFailure
          error={error}
          forbidden="No tienes permiso para ver el registro de jornada."
          onRetry={reload}
        />
      ) : !data ? (
        <Skeleton lines={6} />
      ) : (
        <>
          <Tiles entries={entries} />
          {entries.length === 0 ? (
            <p>Nadie ha fichado este mes</p>
          ) : (
            <EntryTable entries={entries} onCorrect={setDialog} />
          )}
        </>
      )}
      {dialog === 'export' && (
        <ExportDialog
          month={month}
          staffId={staffId}
          person={people.find((person) => person.id === staffId)?.name ?? 'Todas las personas'}
          onClose={close}
        />
      )}
      {dialog === 'punch' && (
        <PunchForDialog people={data?.people ?? []} onDone={done} onClose={close} />
      )}
      {dialog !== null && typeof dialog === 'object' && (
        <CorrectDialog entry={dialog} onDone={done} onClose={close} />
      )}
    </>
  )
}

/** "Turnos y jornada": the working-time record the law asks for, with corrections and the month's files. */
export function TimeclockPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())

  return (
    <StaffShell current={TIMECLOCK_ROUTE} me={me} compact={compact} needs="schedule.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <ShiftTabs current={TIMECLOCK_ROUTE} />
        <div className="flex min-w-0 flex-col gap-2">
          <p className={CAPTION}>Turnos · obligatorio por el RD-ley 8/2019 · se conserva 4 años</p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Registro de jornada
          </h1>
        </div>
        {me.data && <Record />}
      </main>
    </StaffShell>
  )
}
