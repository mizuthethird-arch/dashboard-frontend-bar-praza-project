import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import { loadZones } from '../hours/hours-api'

export type TicketLine = {
  id: string
  variant_id: string
  name: string
  qty: number
  line_cents: number
  note: string | null
  version: number
  sent_at: string | null
  served_at: string | null
  voided_at: string | null
}

export type Ticket = {
  id: string
  number: string
  channel: 'bar' | 'table' | 'phone'
  table_id: string | null
  customer_name: string | null
  total_cents: number
  lines: TicketLine[]
}

export type Variant = { id: string; name: string; price_cents: number }
export type Dish = { id: string; name: string; is_available: boolean; variants: Variant[] }
export type Category = { slug: string; name: string; items: Dish[] }
export type TableOption = { id: string; label: string; zone: string }
export type NewTicket = { channel: Ticket['channel']; table_id?: string; customer_name?: string }
export type LineInput = { variant_id: string; qty: number; note?: string }
export type Outcome = { kind: 'ok'; ticket: Ticket } | { kind: 'refused'; code: string }

const isText = (value: unknown) => typeof value === 'string'
const isTextOrNull = (value: unknown) => value === null || typeof value === 'string'

function isLine(row: unknown): row is TicketLine {
  return (
    isRecord(row) &&
    isText(row.id) &&
    isText(row.variant_id) &&
    isText(row.name) &&
    typeof row.qty === 'number' &&
    typeof row.line_cents === 'number' &&
    typeof row.version === 'number' &&
    isTextOrNull(row.note) &&
    isTextOrNull(row.sent_at) &&
    isTextOrNull(row.served_at) &&
    isTextOrNull(row.voided_at)
  )
}

function isTicket(row: unknown): row is Ticket {
  return (
    isRecord(row) &&
    isText(row.id) &&
    isText(row.number) &&
    ['bar', 'table', 'phone'].includes(String(row.channel)) &&
    isTextOrNull(row.table_id) &&
    isTextOrNull(row.customer_name) &&
    typeof row.total_cents === 'number' &&
    Array.isArray(row.lines) &&
    row.lines.every(isLine)
  )
}

function isVariant(row: unknown): row is Variant {
  return isRecord(row) && isText(row.id) && isText(row.name) && typeof row.price_cents === 'number'
}

function isDish(row: unknown): row is Dish {
  return (
    isRecord(row) &&
    isText(row.id) &&
    isText(row.name) &&
    typeof row.is_available === 'boolean' &&
    Array.isArray(row.variants) &&
    row.variants.every(isVariant)
  )
}

function isCategory(row: unknown): row is Category {
  return (
    isRecord(row) &&
    isText(row.slug) &&
    isText(row.name) &&
    Array.isArray(row.items) &&
    row.items.every(isDish)
  )
}

async function call(path: string, init: RequestInit): Promise<Response> {
  const response = await attempt(`/api/v1${path}`, init)
  if (!(response instanceof Response)) throw new ApiError('network')
  return response
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => {
    throw new ApiError('contract')
  })
}

async function read(path: string): Promise<unknown> {
  const response = await call(path, { cache: 'no-store' })
  if (!response.ok) throw errorForStatus(response.status)
  return readJson(response)
}

/** The open tickets of today, newest first, with their lines. */
export async function loadTickets(): Promise<Ticket[]> {
  const body = await read('/staff/orders')
  const tickets = isRecord(body) ? body.tickets : undefined
  if (!Array.isArray(tickets) || !tickets.every(isTicket)) throw new ApiError('contract')
  return tickets
}

/** The public menu by category, the same one the customers see. */
export async function loadMenu(): Promise<Category[]> {
  const body = await read('/menu')
  const categories = isRecord(body) ? body.categories : undefined
  if (!Array.isArray(categories) || !categories.every(isCategory)) throw new ApiError('contract')
  return categories
}

/** The tables in use, with the zone they are in. */
export async function loadTables(): Promise<TableOption[]> {
  const zones = await loadZones()
  return zones.flatMap((zone) =>
    zone.tables
      .filter((table) => table.is_active && table.id)
      .map((table) => ({ id: String(table.id), label: table.label, zone: zone.name })),
  )
}

async function refusalCode(response: Response): Promise<string> {
  if (response.status === 404) return 'not_found'
  const body: unknown = await response.json().catch(() => undefined)
  const error = isRecord(body) ? body.error : undefined
  return isRecord(error) && isText(error.code) ? String(error.code) : 'conflict'
}

async function write(path: string, method: string, body?: object, key?: string): Promise<Outcome> {
  const headers: Record<string, string> = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (key) headers['Idempotency-Key'] = key
  const response = await call(path, {
    method,
    headers,
    ...(body && { body: JSON.stringify(body) }),
  })
  if (response.status === 409 || response.status === 404) {
    return { kind: 'refused', code: await refusalCode(response) }
  }
  if (!response.ok) throw errorForStatus(response.status)
  const ticket = await readJson(response)
  if (!isTicket(ticket)) throw new ApiError('contract')
  return { kind: 'ok', ticket }
}

const orderPath = (id: string) => `/orders/${encodeURIComponent(id)}`

export const openTicket = (input: NewTicket, key: string) =>
  write('/staff/orders', 'POST', input, key)

export const addLines = (id: string, items: LineInput[], key: string) =>
  write(`${orderPath(id)}/items`, 'POST', { items }, key)

export const removeLine = (id: string, lineId: string, version: number) =>
  write(`${orderPath(id)}/items/${encodeURIComponent(lineId)}`, 'DELETE', { version })

export const sendToKitchen = (id: string) => write(`${orderPath(id)}/send-to-kitchen`, 'POST')

export const markServed = (id: string, lineId: string) =>
  write(`${orderPath(id)}/items/${encodeURIComponent(lineId)}/served`, 'POST')
