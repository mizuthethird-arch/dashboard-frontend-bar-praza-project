import { useContext, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, REPORTS_CLOSE_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { BlockFailure, Skeleton } from '../blocks'
import { INPUT, PRIMARY } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { useResource } from '../use-resource'
import { madridBusinessDate, shortDay } from './business-date'
import { ReportsTabs } from './ReportsTabs'
import { ExportCard } from './ExportCard'
import { loadWeek, saveTally, type TallyDay } from './tally-api'

const CAPTION = '[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const FORBIDDEN = 'No tienes permiso para ver los informes.'
const MAX_COUNT = 10_000

type Typed = Record<string, string>

const shown = (day: TallyDay) => (day.whatsapp === null ? '' : String(day.whatsapp))

function readCount(text: string): number | null {
  if (!/^\d+$/.test(text)) return null
  const count = Number(text)
  return count <= MAX_COUNT ? count : null
}

/** The days whose typed count differs from the stored one, or null when one is not a valid count. */
function changes(days: TallyDay[], typed: Typed): { date: string; count: number }[] | null {
  const changed: { date: string; count: number }[] = []
  for (const day of days) {
    const text = (typed[day.businessDate] ?? shown(day)).trim()
    if (text === shown(day)) continue
    const count = readCount(text)
    if (count === null) return null
    changed.push({ date: day.businessDate, count })
  }
  return changed
}

type CardProps = {
  days: TallyDay[]
  notice: string
  setNotice: (text: string) => void
  onSaved: () => void
}

function TallyCard({ days, notice, setNotice, onSaved }: CardProps) {
  const [typed, setTyped] = useState<Typed>({})
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setNotice('')
    setFailure('')
    const changed = changes(days, typed)
    if (changed === null) {
      setFailure('Escribe un número entero de 0 a 10000.')
      return
    }
    if (changed.length === 0) {
      setNotice('No hay cambios que guardar.')
      return
    }
    setSaving(true)
    try {
      for (const change of changed) await saveTally(change.date, change.count)
      setNotice('Recuento guardado.')
      onSaved()
    } catch (error) {
      setFailure((error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <div className="overflow-x-auto border-2 border-ink">
        <table className="w-full border-collapse [font:var(--text-small)]">
          <thead>
            <tr>
              <th scope="col" className={HEAD}>
                Día
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                App
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                WhatsApp
              </th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.businessDate}>
                <td className={CELL}>{shortDay(day.businessDate)}</td>
                <td className={`${CELL} text-right tabular-nums`}>{day.app}</td>
                <td className={`${CELL} text-right`}>
                  <input
                    inputMode="numeric"
                    aria-label={`WhatsApp ${shortDay(day.businessDate)}`}
                    value={typed[day.businessDate] ?? shown(day)}
                    onChange={(change) =>
                      setTyped({ ...typed, [day.businessDate]: change.target.value })
                    }
                    className={`${INPUT} w-[90px] text-right tabular-nums`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="submit" disabled={saving} className={`${PRIMARY} self-start`}>
        Guardar recuento
      </button>
      {notice && <p role="status">{notice}</p>}
      {failure && (
        <p role="alert" className="font-bold">
          {failure}
        </p>
      )}
    </form>
  )
}

/** "Cierre y exportaciones" in Informes: CSV exports of the reports, and the WhatsApp count of each day. */
export function TallyPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const today = madridBusinessDate(new Date())
  const week = useResource(() => loadWeek(today), today)
  const [notice, setNotice] = useState('')

  if (week.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  return (
    <StaffShell current={REPORTS_CLOSE_ROUTE} me={me} compact={compact} needs="reports.view">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex min-w-0 flex-col gap-2">
          <p className={CAPTION}>Informes · el día se cierra solo a las 06:00</p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Cierre y exportaciones
          </h1>
        </div>
        <ReportsTabs current={REPORTS_CLOSE_ROUTE} />
        <ExportCard today={today} />
        <section
          aria-labelledby="recuento"
          className="flex flex-col gap-3 border-2 border-ink bg-paper-deep p-5 shadow-block"
        >
          <h2 id="recuento" className="[font:var(--text-heading)]">
            Recuento App vs WhatsApp
          </h2>
          <p className="[font:var(--text-small)] text-ink-muted">
            Apunta cuántos pedidos llegaron por WhatsApp para comparar con la app.
          </p>
          {week.data ? (
            <TallyCard
              key={week.data.map(shown).join()}
              days={week.data}
              notice={notice}
              setNotice={setNotice}
              onSaved={week.reload}
            />
          ) : week.error ? (
            <BlockFailure error={week.error} forbidden={FORBIDDEN} onRetry={week.reload} />
          ) : (
            <Skeleton lines={4} />
          )}
        </section>
      </main>
    </StaffShell>
  )
}
