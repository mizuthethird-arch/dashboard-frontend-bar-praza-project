import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { call, change, isNumber, isRecord, isText, send } from './bill-api'

export type ShiftTotals = {
  cash_cents: number
  card_terminal_cents: number
  comped_cents: number
  cash_refunded_cents: number
  card_terminal_refunded_cents: number
}

export type Shift = {
  id: string
  business_date: string
  status: 'open' | 'closed'
  opened_by: string
  opened_by_name: string
  opened_at: string
  float_cents: number
  totals: ShiftTotals
  expected_cash_cents: number
  closed_by: string | null
  closed_by_name: string | null
  closed_at: string | null
  counted_cash_cents: number | null
  difference_cents: number | null
  note: string | null
}

export type CloseRequest = { counted_cash_cents: number; note?: string }

const TOTALS = [
  'cash_cents',
  'card_terminal_cents',
  'comped_cents',
  'cash_refunded_cents',
  'card_terminal_refunded_cents',
]
const orNull = (check: (value: unknown) => boolean) => (value: unknown) =>
  value === null || check(value)
const nullableText = orNull(isText)
const nullableNumber = orNull(isNumber)

const isTotals = (row: unknown): row is ShiftTotals =>
  isRecord(row) && TOTALS.every((name) => isNumber(row[name]))

const isShift = (row: unknown): row is Shift =>
  isRecord(row) &&
  isText(row.id) &&
  isText(row.business_date) &&
  (row.status === 'open' || row.status === 'closed') &&
  isText(row.opened_by_name) &&
  isNumber(row.float_cents) &&
  isTotals(row.totals) &&
  isNumber(row.expected_cash_cents) &&
  nullableText(row.closed_at) &&
  nullableNumber(row.counted_cash_cents) &&
  nullableNumber(row.difference_cents) &&
  nullableText(row.note)

/** The open shift, else the shift of today's business day, or null when none was opened. */
export async function loadCurrentShift(): Promise<Shift | null> {
  const response = await call('/api/v1/shifts/current', { cache: 'no-store' })
  if (!response.ok) throw errorForStatus(response.status)
  const body: unknown = await response.json().catch(() => null)
  if (!isRecord(body) || !('shift' in body)) throw new ApiError('contract')
  if (body.shift === null) return null
  if (!isShift(body.shift)) throw new ApiError('contract')
  return body.shift
}

/** Opens today's shift with the cash in the till. The same key sent twice makes one shift. */
export const openShift = (floatCents: number, key: string) =>
  change('/api/v1/shifts', send('POST', key, { float_cents: floatCents }), isShift)

/** Closes a shift with the cash counted and, when it differs from the expected cash, a note. */
export const closeShift = (id: string, request: CloseRequest, key: string) =>
  change(`/api/v1/shifts/${encodeURIComponent(id)}/close`, send('POST', key, request), isShift)
