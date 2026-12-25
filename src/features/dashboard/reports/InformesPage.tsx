import { useContext, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { LOGIN_ROUTE, REPORTS_CLOSE_ROUTE, REPORTS_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { useResource } from '../use-resource'
import { madridBusinessDate, type Period } from './business-date'
import { loadReport } from './informes-api'
import { ChannelCard, CompareCard, DaysCard, HoursCard, KpiRow, TopCard } from './InformesParts'
import { isValidPeriod, periodFor, periodText, previousPeriod, type PeriodChoice } from './period'
import { ReportsTabs } from './ReportsTabs'

const CAPTION = '[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const FORBIDDEN = 'No tienes permiso para ver los informes.'
const CHOICES: { value: PeriodChoice; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: '7 días' },
  { value: 'month', label: 'Mes' },
  { value: 'custom', label: 'Elegir…' },
]

/** "Informes": sales, orders per day, channels, peak hours and top dishes of a period, against the one before. */
export function InformesPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const today = madridBusinessDate(new Date())
  const [choice, setChoice] = useState<PeriodChoice>('week')
  const [custom, setCustom] = useState<Period>({ from: '', to: '' })
  const [applied, setApplied] = useState<Period>(periodFor('week', today))
  const [problem, setProblem] = useState(false)

  const period = choice === 'custom' ? applied : periodFor(choice, today)
  const previous = previousPeriod(period)
  const report = useResource(() => loadReport(period, previous), `${period.from}:${period.to}`)

  if (report.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  const apply = (event: FormEvent) => {
    event.preventDefault()
    setProblem(!isValidPeriod(custom))
    if (isValidPeriod(custom)) setApplied(custom)
  }

  return (
    <StaffShell current={REPORTS_ROUTE} me={me} compact={compact} needs="reports.view">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <ReportsTabs current={REPORTS_ROUTE} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <p
              className={CAPTION}
            >{`Informes · ${periodText(period)} vs. ${periodText(previous)}`}</p>
            <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
              Informes
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Periodo" className="flex border-2 border-ink">
              {CHOICES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={option.value === choice}
                  onClick={() => setChoice(option.value)}
                  className={`min-h-10 px-4 font-semibold ${
                    option.value === choice ? 'bg-ink text-paper' : 'bg-paper text-ink'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <Link to={REPORTS_CLOSE_ROUTE} className={SECONDARY}>
              Cierre del día
            </Link>
            <Link to={REPORTS_CLOSE_ROUTE} className={PRIMARY}>
              Exportar
            </Link>
          </div>
        </div>
        {choice === 'custom' && (
          <form onSubmit={apply} className="flex flex-wrap items-end gap-3">
            <label className={LABEL}>
              Desde
              <input
                type="date"
                value={custom.from}
                onChange={(change) => setCustom({ ...custom, from: change.target.value })}
                className={INPUT}
              />
            </label>
            <label className={LABEL}>
              Hasta
              <input
                type="date"
                value={custom.to}
                onChange={(change) => setCustom({ ...custom, to: change.target.value })}
                className={INPUT}
              />
            </label>
            <button type="submit" className={PRIMARY}>
              Aplicar
            </button>
            {problem && (
              <p role="alert" className="font-bold text-vino">
                Elige un periodo de entre 1 y 366 días.
              </p>
            )}
          </form>
        )}
        {report.data ? (
          <>
            <KpiRow report={report.data} previous={previous} />
            <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <DaysCard days={report.data.days} />
              <ChannelCard days={report.data.days} />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <HoursCard hours={report.data.hours} />
              <TopCard products={report.data.products} />
            </div>
            <CompareCard report={report.data} period={period} previous={previous} />
          </>
        ) : report.error ? (
          <BlockFailure error={report.error} forbidden={FORBIDDEN} onRetry={report.reload} />
        ) : (
          <Skeleton lines={6} />
        )}
      </main>
    </StaffShell>
  )
}
