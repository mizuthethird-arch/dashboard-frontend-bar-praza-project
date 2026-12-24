import { isRecord } from '../../auth/device'
import { ask, bodyOf, explain, hasList } from '../api/ask'
import { texts } from '../hours/hours-api'

export type Rule = 'hours' | 'equal'
export type Share = { staff_id: string; staff_name: string; hours: number; amount_cents: number }
export type NewPool = { period_start: string; period_end: string; total_cents: number; rule: Rule }
export type Pool = NewPool & {
  id: string
  closed_at: string | null
  closed_by_name: string | null
  shares: Share[]
}
export type MyTip = {
  period_start: string
  period_end: string
  hours: number
  amount_cents: number
}

const POOLS = '/api/v1/tips/pools'
const REFUSALS = {
  period_overlaps: 'Ya hay un bote con alguno de esos días.',
  pool_closed: 'Este bote ya está cerrado. Vuelve a cargar la página.',
  period_not_over: 'El periodo aún no ha terminado. Podrás cerrarlo al día siguiente.',
  open_entries: 'Alguien no ha fichado la salida. Corrígelo en Registro de jornada.',
  no_hours: 'Nadie ha fichado horas en este periodo.',
}

const isTextOrNull = (value: unknown) => value === null || typeof value === 'string'
const isAmounts = (row: Record<string, unknown>) =>
  typeof row.hours === 'number' && typeof row.amount_cents === 'number'

const isShare = (row: unknown): row is Share =>
  isRecord(row) && texts(row, 'staff_id', 'staff_name') && isAmounts(row)

const isPool = (row: unknown): row is Pool =>
  isRecord(row) &&
  texts(row, 'id', 'period_start', 'period_end') &&
  typeof row.total_cents === 'number' &&
  (row.rule === 'hours' || row.rule === 'equal') &&
  isTextOrNull(row.closed_at) &&
  isTextOrNull(row.closed_by_name) &&
  Array.isArray(row.shares) &&
  row.shares.every(isShare)

const isMyTip = (row: unknown): row is MyTip =>
  isRecord(row) && texts(row, 'period_start', 'period_end') && isAmounts(row)

async function change(path: string, method: string, body?: object): Promise<Pool> {
  const answer = await ask(path, method, body)
  explain(answer, REFUSALS)
  return bodyOf(answer, isPool)
}

const poolPath = (id: string) => `${POOLS}/${encodeURIComponent(id)}`

/** The tip pools, newest first. An open one carries the split it would have now. */
export const loadPools = async () =>
  bodyOf(await ask(POOLS), hasList('items', isPool)).items as Pool[]

export const openPool = (pool: NewPool) => change(POOLS, 'POST', pool)
export const changePool = (id: string, pool: Partial<Pick<Pool, 'total_cents' | 'rule'>>) =>
  change(poolPath(id), 'PATCH', pool)

/** Fixes the split of a pool. It cannot be changed afterwards. */
export const closePool = (id: string) => change(`${poolPath(id)}/close`, 'POST')

/** What the signed-in person got from the closed pools, newest first. */
export const loadMyTips = async () =>
  bodyOf(await ask('/api/v1/me/tips'), hasList('items', isMyTip)).items as MyTip[]
