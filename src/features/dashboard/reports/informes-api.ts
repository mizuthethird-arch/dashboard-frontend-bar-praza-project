import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import type { Period } from './business-date'

export type Summary = {
  orders: number
  cancelled: number
  revenue_cents: number
  average_ticket_cents: number | null
  on_time_pct: number | null
}
export type DayOrders = {
  business_date: string
  app: number
  bar_and_table: number
  total: number
  whatsapp: number | null
}
export type ProductSales = { variant_id: string; name: string; qty: number }
export type HourLoad = { hour: number; orders: number; late: number }

export type Report = {
  summary: Summary
  previousSummary: Summary
  days: DayOrders[]
  previousDays: DayOrders[]
  products: ProductSales[]
  hours: HourLoad[]
}

const isNumber = (value: unknown) => typeof value === 'number'
const isNumberOrNull = (value: unknown) => value === null || typeof value === 'number'

function isSummary(row: unknown): row is Summary {
  return (
    isRecord(row) &&
    isNumber(row.orders) &&
    isNumber(row.cancelled) &&
    isNumber(row.revenue_cents) &&
    isNumberOrNull(row.average_ticket_cents) &&
    isNumberOrNull(row.on_time_pct)
  )
}

function isDay(row: unknown): row is DayOrders {
  return (
    isRecord(row) &&
    typeof row.business_date === 'string' &&
    isNumber(row.app) &&
    isNumber(row.bar_and_table) &&
    isNumber(row.total) &&
    isNumberOrNull(row.whatsapp)
  )
}

function isProduct(row: unknown): row is ProductSales {
  return (
    isRecord(row) &&
    typeof row.variant_id === 'string' &&
    typeof row.name === 'string' &&
    isNumber(row.qty)
  )
}

function isHour(row: unknown): row is HourLoad {
  return isRecord(row) && isNumber(row.hour) && isNumber(row.orders) && isNumber(row.late)
}

async function get(report: string, period: Period): Promise<unknown> {
  const path = `/api/v1/reports/${report}?from=${period.from}&to=${period.to}`
  const response = await attempt(path, { cache: 'no-store' })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (!response.ok) throw errorForStatus(response.status)
  return response.json().catch(() => {
    throw new ApiError('contract')
  })
}

function summaryOf(body: unknown): Summary {
  if (!isSummary(body)) throw new ApiError('contract')
  return body
}

function listOf<T>(body: unknown, key: string, isItem: (row: unknown) => row is T): T[] {
  const rows = isRecord(body) ? body[key] : undefined
  if (!Array.isArray(rows) || !rows.every(isItem)) throw new ApiError('contract')
  return rows
}

/** Everything the Informes view shows for a period, and the figures of the period before it. */
export async function loadReport(period: Period, previous: Period): Promise<Report> {
  const [summary, previousSummary, days, previousDays, products, hours] = await Promise.all([
    get('summary', period),
    get('summary', previous),
    get('orders-by-day', period),
    get('orders-by-day', previous),
    get('top-products', period),
    get('peak-hours', period),
  ])
  return {
    summary: summaryOf(summary),
    previousSummary: summaryOf(previousSummary),
    days: listOf(days, 'days', isDay),
    previousDays: listOf(previousDays, 'days', isDay),
    products: listOf(products, 'products', isProduct),
    hours: listOf(hours, 'hours', isHour),
  }
}
