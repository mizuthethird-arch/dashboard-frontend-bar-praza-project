import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import type { StockUnit } from '../stock/quantity'

export type OrderStatus = 'draft' | 'sent' | 'partially_received' | 'received'
export type SendChannel = 'email' | 'whatsapp' | 'manual'

export type OrderLine = {
  id: string
  stock_item_id: string
  name: string
  unit: StockUnit
  quantity_milli: number
  received_milli: number
  price_cents: number | null
  received_price_cents: number | null
  pack_quantity_milli: number | null
  over_received: boolean
  price_changed: boolean
}

export type PurchaseOrder = {
  id: string
  number: number
  status: OrderStatus
  supplier_id: string
  supplier_name: string
  supplier_email: string | null
  supplier_phone: string | null
  message_text: string
  created_at: string
  lines: OrderLine[]
}

export type NewOrder = {
  supplier_id: string
  lines: { stock_item_id: string; quantity_milli: number }[]
}

export type Receipt = {
  lines: { line_id: string; quantity_milli: number; price_cents?: number }[]
  close: boolean
}

export type SupplierPrice = {
  stock_item_id: string
  name: string
  unit: StockUnit
  supplier_name: string | null
  price_cents: number | null
  pack_quantity_milli: number | null
}

export type InvoiceLine = {
  description: string
  stock_item_id: string | null
  quantity_milli: number
  unit_price_cents: number
  pack_quantity_milli: number | null
}

export type SupplierInvoice = {
  id: string
  status: 'draft' | 'confirmed'
  ocr: 'pending' | 'done' | 'failed'
  supplier_name: string | null
  invoice_number: string | null
  issue_date: string | null
  total_cents: number | null
  file_url: string | null
  created_at: string
  lines: InvoiceLine[]
}

export type ConfirmedInvoice = {
  supplier_name: string
  invoice_number: string
  issue_date: string
  total_cents: number
  lines: (Omit<InvoiceLine, 'pack_quantity_milli'> & { pack_quantity_milli?: number })[]
}

const isOrder = (row: unknown): row is PurchaseOrder =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.number === 'number' &&
  typeof row.status === 'string' &&
  Array.isArray(row.lines)

const isPrice = (row: unknown): row is SupplierPrice =>
  isRecord(row) && typeof row.stock_item_id === 'string' && typeof row.name === 'string'

const isInvoice = (row: unknown): row is SupplierInvoice =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.status === 'string' &&
  Array.isArray(row.lines)

function oneOf<T>(body: unknown, check: (row: unknown) => row is T): T {
  if (!check(body)) throw new ApiError('contract')
  return body
}

function listOf<T>(body: unknown, check: (row: unknown) => row is T): T[] {
  const items = isRecord(body) ? body.items : undefined
  if (!Array.isArray(items) || !items.every(check)) throw new ApiError('contract')
  return items
}

const at = (path: string, id: string, action = '') => `${path}/${encodeURIComponent(id)}${action}`

export const loadOrders = async () => listOf(await callService('/purchase-orders'), isOrder)

export const createOrder = async (body: NewOrder, idempotencyKey: string) =>
  oneOf(await callService('/purchase-orders', { method: 'POST', body, idempotencyKey }), isOrder)

export const sendOrder = async (id: string, channel: SendChannel) =>
  oneOf(
    await callService(at('/purchase-orders', id, '/send'), { method: 'POST', body: { channel } }),
    isOrder,
  )

export const receiveOrder = async (id: string, body: Receipt, idempotencyKey: string) =>
  oneOf(
    await callService(at('/purchase-orders', id, '/receive'), {
      method: 'POST',
      body,
      idempotencyKey,
    }),
    isOrder,
  )

export const loadPrices = async () => listOf(await callService('/supplier-prices'), isPrice)

export const savePrice = async (
  id: string,
  body: { price_cents: number; pack_quantity_milli: number },
) => oneOf(await callService(at('/supplier-prices', id), { method: 'PUT', body }), isPrice)

export const loadInvoices = async () => listOf(await callService('/supplier-invoices'), isInvoice)

export const loadInvoice = async (id: string) =>
  oneOf(await callService(at('/supplier-invoices', id)), isInvoice)

export const readInvoice = async (id: string) =>
  oneOf(await callService(at('/supplier-invoices', id, '/read'), { method: 'POST' }), isInvoice)

export const confirmInvoice = async (id: string, body: ConfirmedInvoice) =>
  oneOf(
    await callService(at('/supplier-invoices', id, '/confirm'), { method: 'POST', body }),
    isInvoice,
  )

export const INVOICE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const MAX_INVOICE_BYTES = 8 * 1024 * 1024

/** The reason the file cannot be uploaded, or null. */
export function invoiceFileProblem(file: File): string | null {
  if (!INVOICE_TYPES.includes(file.type) || file.size > MAX_INVOICE_BYTES) {
    return 'La factura tiene que ser una foto JPEG, PNG o WebP, o un PDF, de 8 MB como máximo.'
  }
  return null
}

/** Sends the file straight to the storage with a signed address and answers the id of its invoice. */
export async function uploadInvoice(file: File): Promise<string> {
  const ticket = await callService('/supplier-invoices', {
    method: 'POST',
    body: { content_type: file.type, bytes: file.size },
  })
  if (!isRecord(ticket) || typeof ticket.id !== 'string' || typeof ticket.upload_url !== 'string') {
    throw new ApiError('contract')
  }
  const sent = await fetch(ticket.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  }).catch(() => null)
  if (sent === null) throw new ApiError('network')
  if (!sent.ok) throw new ApiError('server')
  return ticket.id
}
