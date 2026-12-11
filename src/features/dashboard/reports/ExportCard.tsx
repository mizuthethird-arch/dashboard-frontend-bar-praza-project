import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { lastWeek, thisMonth, type Period } from './business-date'
import { requestExport, type ExportKind } from './export-api'

const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const CELL = 'border-b border-ink p-3 text-left align-middle'

const KIND_LABELS: Record<ExportKind, string> = {
  products: 'Ventas por plato',
  orders: 'Pedidos',
  peak_hours: 'Horas punta',
}

type PeriodChoice = 'this_month' | 'last_week' | 'custom'

type Job = {
  id: number
  kind: ExportKind
  period: Period
  status: 'busy' | 'ready' | 'failed'
  url?: string
}

const monthName = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', month: 'short' })

function dayMonth(date: string): { day: string; month: string } {
  const at = new Date(`${date}T12:00:00Z`)
  return { day: String(at.getUTCDate()), month: monthName.format(at).replace('.', '') }
}

/** A period as the table writes it: "1–9 dic" or "30 nov–6 dic". */
function periodText(period: Period): string {
  const from = dayMonth(period.from)
  const to = dayMonth(period.to)
  if (from.month === to.month) return `${from.day}–${to.day} ${to.month}`
  return `${from.day} ${from.month}–${to.day} ${to.month}`
}

function JobRow({ job, onRetry }: { job: Job; onRetry: () => void }) {
  return (
    <tr>
      <td className={CELL}>{KIND_LABELS[job.kind]}</td>
      <td className={CELL}>CSV</td>
      <td className={CELL}>{periodText(job.period)}</td>
      <td className={CELL}>
        {job.status === 'busy' ? 'Generando' : job.status === 'ready' ? 'Lista' : 'Error'}
      </td>
      <td className={`${CELL} text-right`}>
        {job.status === 'ready' && (
          <a href={job.url} className={SECONDARY}>
            Descargar
          </a>
        )}
        {job.status === 'failed' && (
          <button type="button" onClick={onRetry} className={SECONDARY}>
            Reintentar
          </button>
        )}
      </td>
    </tr>
  )
}

/** "Nueva exportación": the owner picks a report and a period and downloads its CSV. */
export function ExportCard({ today }: { today: string }) {
  const [kind, setKind] = useState<ExportKind>('products')
  const [choice, setChoice] = useState<PeriodChoice>('this_month')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [jobs, setJobs] = useState<Job[]>([])
  const [failure, setFailure] = useState('')

  const update = (id: number, change: Partial<Job>) =>
    setJobs((list) => list.map((job) => (job.id === id ? { ...job, ...change } : job)))

  const run = async (job: Job) => {
    update(job.id, { status: 'busy' })
    try {
      const { url } = await requestExport(job.kind, job.period)
      update(job.id, { status: 'ready', url })
    } catch {
      update(job.id, { status: 'failed' })
    }
  }

  const generate = (event: FormEvent) => {
    event.preventDefault()
    setFailure('')
    let period: Period = thisMonth(today)
    if (choice === 'last_week') period = lastWeek(today)
    if (choice === 'custom') period = { from, to }
    if (!period.from || !period.to || period.from > period.to) {
      setFailure('Elige un periodo de un día o más.')
      return
    }
    const job: Job = { id: Date.now() + jobs.length, kind, period, status: 'busy' }
    setJobs((list) => [job, ...list])
    void run(job)
  }

  return (
    <section
      aria-labelledby="nueva-exportacion"
      className="flex flex-col gap-3 border-2 border-ink bg-paper-deep p-5 shadow-block"
    >
      <h2 id="nueva-exportacion" className="[font:var(--text-heading)]">
        Nueva exportación
      </h2>
      <form onSubmit={generate} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={LABEL}>
            Informe
            <select
              value={kind}
              onChange={(change) => setKind(change.target.value as ExportKind)}
              className={INPUT}
            >
              <option value="products">Ventas por plato</option>
              <option value="orders">Pedidos</option>
              <option value="peak_hours">Horas punta</option>
            </select>
          </label>
          <label className={LABEL}>
            Formato
            <select className={INPUT} defaultValue="csv">
              <option value="csv">CSV</option>
            </select>
          </label>
          <label className={LABEL}>
            Periodo
            <select
              value={choice}
              onChange={(change) => setChoice(change.target.value as PeriodChoice)}
              className={INPUT}
            >
              <option value="this_month">Este mes</option>
              <option value="last_week">Semana pasada</option>
              <option value="custom">Elegir…</option>
            </select>
          </label>
        </div>
        {choice === 'custom' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={LABEL}>
              Desde
              <input
                type="date"
                value={from}
                max={today}
                onChange={(change) => setFrom(change.target.value)}
                className={INPUT}
              />
            </label>
            <label className={LABEL}>
              Hasta
              <input
                type="date"
                value={to}
                max={today}
                onChange={(change) => setTo(change.target.value)}
                className={INPUT}
              />
            </label>
          </div>
        )}
        <button type="submit" className={`${PRIMARY} self-start`}>
          Generar
        </button>
        {failure && (
          <p role="alert" className="font-bold">
            {failure}
          </p>
        )}
      </form>
      {jobs.length > 0 && (
        <div className="overflow-x-auto border-2 border-ink">
          <table className="w-full border-collapse [font:var(--text-small)]">
            <thead>
              <tr>
                {['Exportación', 'Formato', 'Periodo', 'Estado'].map((heading) => (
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
              {jobs.map((job) => (
                <JobRow key={job.id} job={job} onRetry={() => void run(job)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="[font:var(--text-small)] text-ink-muted">El enlace caduca a los 15 minutos.</p>
    </section>
  )
}
