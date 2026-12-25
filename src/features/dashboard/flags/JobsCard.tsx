import { useState } from 'react'
import { whenText } from '../bar/audit-format'
import { Card, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { Tag, type TagTone } from '../Tag'
import { closeDay, loadJobs, type Job, type JobStatus } from './jobs-api'

const NAMES: Record<string, string> = {
  'close-business-day': 'Cierre del día',
  forecast: 'Previsión de demanda',
  'weather-sync': 'Tiempo y partidos',
  'cost-refresh': 'Coste de los platos',
  'cleanup-unconfirmed-photos': 'Limpieza de fotos',
}

const STATES: Record<JobStatus | 'never', { tone: TagTone; words: string }> = {
  done: { tone: 'ok', words: 'Correcta' },
  failed: { tone: 'late', words: 'Falló' },
  running: { tone: 'warn', words: 'En marcha' },
  never: { tone: 'off', words: 'Sin ejecutar' },
}

const nameOf = (job: Job) => (Object.hasOwn(NAMES, job.name) ? NAMES[job.name] : job.name)

function JobRow({ job }: { job: Job }) {
  const { tone, words } = STATES[job.status ?? 'never']
  return (
    <tr>
      <td className={CELL}>{nameOf(job)}</td>
      <td className={`${CELL} tabular-nums`}>{job.runs_at}</td>
      <td className={`${CELL} whitespace-nowrap`}>
        {job.last_run_at ? whenText(job.last_run_at) : '—'}
      </td>
      <td className={CELL}>
        <Tag tone={tone}>{words}</Tag>
      </td>
    </tr>
  )
}

function Jobs({ jobs, onClosed }: { jobs: Job[]; onClosed: () => void }) {
  const { saving, status, run } = useSave()
  const [closedDay, setClosedDay] = useState('')

  const close = () => {
    setClosedDay('')
    void run(async () => {
      const [year, month, day] = (await closeDay()).split('-')
      setClosedDay(`${day}/${month}/${year}`)
      onClosed()
    })
  }

  if (jobs.length === 0) return <p>No hay tareas programadas.</p>
  return (
    <>
      <DataTable headings={['Tarea', 'Cuándo', 'Última', 'Estado']}>
        {jobs.map((job) => (
          <JobRow key={job.name} job={job} />
        ))}
      </DataTable>
      {status}
      {closedDay && (
        <p role="status" className="[font:var(--text-small)]">
          Cierre del {closedDay} hecho.
        </p>
      )}
      <div>
        <button type="button" disabled={saving} onClick={close} className={SECONDARY}>
          Ejecutar cierre del día ahora
        </button>
      </div>
    </>
  )
}

/** "Tareas programadas": when each nightly job runs and how its last run went. */
export function JobsCard() {
  return (
    <Card
      id="tareas"
      title="Tareas programadas"
      load={loadJobs}
      forbidden="No tienes permiso para ver las tareas."
    >
      {(jobs, { reload }) => <Jobs jobs={jobs} onClosed={reload} />}
    </Card>
  )
}
