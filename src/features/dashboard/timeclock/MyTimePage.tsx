import { useContext, useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, MY_TIME_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { PRIMARY } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { useResource } from '../use-resource'
import { dayOf, durationText, minutesOf, monthsBefore, thisMonth, timeOf } from './format'
import { MyShifts } from './MyShifts'
import { PinDialog } from './PinDialog'
import { loadEntries, type TimeEntry } from './timeclock-api'

/** The entries in force of this month and the one before, newest first. */
async function loadMine(staffId: string): Promise<TimeEntry[]> {
  const month = thisMonth()
  const lists = await Promise.all([
    loadEntries(month, staffId),
    loadEntries(monthsBefore(month, 1), staffId),
  ])
  return lists
    .flatMap((list) => list.items)
    .filter((entry) => !entry.superseded)
    .sort((a, b) => b.clock_in_at.localeCompare(a.clock_in_at))
}

function spanOf(entry: TimeEntry): string {
  const start = timeOf(entry.clock_in_at)
  if (!entry.clock_out_at) return `${start} · en curso`
  return `${start} a ${timeOf(entry.clock_out_at)} · ${durationText(minutesOf(entry))}`
}

function MyRecord({ staffId }: { staffId: string }) {
  const [asking, setAsking] = useState(false)
  const { data, error, reload } = useResource(() => loadMine(staffId))

  if (error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />
  if (error) {
    return (
      <BlockFailure error={error} forbidden="No tienes permiso para fichar." onRetry={reload} />
    )
  }
  if (!data) return <Skeleton lines={5} />

  const open = data.find((entry) => !entry.clock_out_at)
  const label = open ? 'Fichar salida' : 'Fichar entrada'
  const done = () => {
    setAsking(false)
    reload()
  }

  return (
    <>
      <Block id="my-time-now" title="Ahora">
        <p className="[font:var(--text-display-m)]">
          {open ? `Fichada desde ${timeOf(open.clock_in_at)}` : 'Sin fichar'}
        </p>
        {open && <p>{`Llevas ${durationText(minutesOf(open))}`}</p>}
        <button type="button" onClick={() => setAsking(true)} className={PRIMARY}>
          {label}
        </button>
      </Block>
      <Block id="my-time-last" title="Últimos registros">
        {data.length === 0 ? (
          <p>Todavía no hay registros.</p>
        ) : (
          <ul className="flex flex-col">
            {data.map((entry) => (
              <li
                key={entry.id}
                className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-ink py-2"
              >
                <span>{dayOf(entry.clock_in_at)}</span>
                <span className="tabular-nums">{spanOf(entry)}</span>
              </li>
            ))}
          </ul>
        )}
      </Block>
      <p className="[font:var(--text-small)] text-ink-muted">
        El registro diario es obligatorio (art. 34.9 ET). Si te equivocas, pide a tu encargado que
        lo corrija: el original se conserva.
      </p>
      {asking && (
        <PinDialog
          kind={open ? 'clock-out' : 'clock-in'}
          label={label}
          onDone={done}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  )
}

/** "Mi jornada": each person clocks in and out with their PIN and sees their own entries. */
export function MyTimePage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())

  return (
    <StaffShell current={MY_TIME_ROUTE} me={me} compact={compact} needs="timeclock.self">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:max-w-3xl md:px-8 md:pt-8">
        <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
          Mi jornada
        </h1>
        {me.data && (
          <>
            <MyRecord staffId={me.data.staffId} />
            <MyShifts />
          </>
        )}
      </main>
    </StaffShell>
  )
}
