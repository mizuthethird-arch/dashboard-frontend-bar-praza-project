import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import { lastDays } from './business-date'

const DAYS = 7

export type TallyDay = { businessDate: string; app: number; whatsapp: number | null }

function toDay(row: unknown): TallyDay | null {
  if (!isRecord(row)) return null
  const { business_date, app, whatsapp } = row
  if (typeof business_date !== 'string' || typeof app !== 'number') return null
  if (whatsapp !== null && typeof whatsapp !== 'number') return null
  return { businessDate: business_date, app, whatsapp }
}

/** The 7 days that end on `today`, newest first, with app orders and the WhatsApp count entered. */
export async function loadWeek(today: string): Promise<TallyDay[]> {
  const dates = lastDays(today, DAYS)
  const path = `/api/v1/reports/orders-by-day?from=${dates[0] ?? today}&to=${today}`
  const response = await attempt(path, { cache: 'no-store' })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (!response.ok) throw errorForStatus(response.status)
  const body: unknown = await response.json()
  const rows = isRecord(body) && Array.isArray(body.days) ? body.days.map(toDay) : [null]
  const days = rows.filter((day): day is TallyDay => day !== null)
  if (days.length !== rows.length) throw new ApiError('contract')
  return days.reverse()
}

/** Stores the WhatsApp count of one business date. */
export async function saveTally(businessDate: string, count: number): Promise<void> {
  const response = await attempt('/api/v1/reports/channel-tallies', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ business_date: businessDate, channel: 'whatsapp', count }),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (!response.ok) throw errorForStatus(response.status)
}
