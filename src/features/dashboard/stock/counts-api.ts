import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import type { StockUnit } from './quantity'

export type CountLine = {
  stock_item_id: string
  name: string
  unit: StockUnit
  expected_milli: number
  counted_milli: number | null
  delta_milli: number | null
}

export type StockCount = {
  id: string
  status: 'open' | 'closed'
  started_at: string
  started_by: string
  closed_at: string | null
  closed_by: string | null
  lines: CountLine[]
}

export type CountedLine = { stock_item_id: string; counted_milli: number }

const nullableNumber = (value: unknown) => value === null || typeof value === 'number'

function isLine(row: unknown): row is CountLine {
  return (
    isRecord(row) &&
    typeof row.stock_item_id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.unit === 'string' &&
    typeof row.expected_milli === 'number' &&
    nullableNumber(row.counted_milli) &&
    nullableNumber(row.delta_milli)
  )
}

function isCount(body: unknown): body is StockCount {
  return (
    isRecord(body) &&
    typeof body.id === 'string' &&
    typeof body.started_at === 'string' &&
    typeof body.started_by === 'string' &&
    Array.isArray(body.lines) &&
    body.lines.every(isLine)
  )
}

/** Sends one count call and reads the count, or the conflict code the server answered with 409. */
async function send<C extends string>(
  url: string,
  init: RequestInit,
  conflict: C,
): Promise<StockCount | C> {
  const response = await attempt(url, {
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 400) throw new ApiError('invalid')
  const body: unknown = await response.json().catch(() => undefined)
  if (response.status === 409 && isRecord(body) && isRecord(body.error)) {
    if (body.error.code === conflict) return conflict
  }
  if (!response.ok) throw errorForStatus(response.status)
  if (!isCount(body)) throw new ApiError('contract')
  return body
}

/** The open count of the bar, or null when nobody is counting. */
export async function loadCurrentCount(): Promise<StockCount | null> {
  const response = await attempt('/api/v1/stock/counts/current', { cache: 'no-store' })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 404) return null
  if (!response.ok) throw errorForStatus(response.status)
  const body: unknown = await response.json()
  if (!isCount(body)) throw new ApiError('contract')
  return body
}

/** Starts a full count of every tracked item; count_open when another device started one. */
export function startCount(): Promise<StockCount | 'count_open'> {
  return send('/api/v1/stock/counts', { method: 'POST' }, 'count_open')
}

/** Saves counted quantities; the same lines sent twice leave the same count. */
export function saveCountLines(
  id: string,
  lines: CountedLine[],
): Promise<StockCount | 'count_closed'> {
  const init = { method: 'PUT', body: JSON.stringify({ lines }) }
  return send(`/api/v1/stock/counts/${id}/lines`, init, 'count_closed')
}

/** Closes the count into adjustment movements; lines not counted stay as they are. */
export function closeCount(id: string): Promise<StockCount | 'count_closed'> {
  const init = { method: 'POST', body: JSON.stringify({ skip_uncounted: true }) }
  return send(`/api/v1/stock/counts/${id}/close`, init, 'count_closed')
}
