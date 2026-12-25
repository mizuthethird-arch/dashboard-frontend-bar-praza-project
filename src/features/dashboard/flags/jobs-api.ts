import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import { hasList } from '../api/ask'

const STATUSES = ['running', 'done', 'failed'] as const

export type JobStatus = (typeof STATUSES)[number]

export type Job = {
  name: string
  runs_at: string
  /** Null when the job never ran. */
  status: JobStatus | null
  last_run_at: string | null
}

const isJob = (row: unknown): row is Job =>
  isRecord(row) &&
  typeof row.name === 'string' &&
  typeof row.runs_at === 'string' &&
  (row.status === null || STATUSES.some((status) => status === row.status)) &&
  (row.last_run_at === null || typeof row.last_run_at === 'string')

export async function loadJobs(): Promise<Job[]> {
  const body = await callService('/jobs')
  if (!hasList('items', isJob)(body)) throw new ApiError('contract')
  return body.items as Job[]
}

/** Closes the last business day that is over and answers its date, YYYY-MM-DD. */
export async function closeDay(): Promise<string> {
  const run = await callService('/jobs/close-business-day', { method: 'POST' })
  if (!isRecord(run) || typeof run.run_key !== 'string') throw new ApiError('contract')
  return run.run_key
}
