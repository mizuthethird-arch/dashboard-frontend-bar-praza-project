import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'

export type BillLine = { id: string; name: string; qty: number; price_cents: number }
export type LineQty = { line_id: string; qty: number }

export type SplitPart = {
  id: string
  position: number
  label: string | null
  amount_cents: number
  lines: LineQty[] | null
  payment_id: string | null
}

export type Split = {
  id: string
  order_id: string
  mode: 'equal' | 'items' | 'amount'
  total_cents: number
  status: 'open' | 'settled' | 'cancelled'
  parts: SplitPart[]
}

export type CompReason = 'regular_customer' | 'long_wait' | 'bar_error' | 'staff'

export type Comp = {
  id: string
  order_id: string
  kind: 'lines' | 'percent' | 'amount'
  amount_cents: number
  reason: CompReason
  lines: LineQty[] | null
}

export type Bill = {
  order_id: string
  total_cents: number
  paid_cents: number
  comped_cents: number
  due_cents: number
  items: BillLine[]
  comps: Comp[]
  split: Split | null
}

export type Payment = {
  id: string
  /** cash, card_terminal, gift_card or one of the ways of the web. */
  method: string
  amount_cents: number
  change_cents: number
  refunded_cents: number
  split_part_id: string | null
}

export type OrderPayments = {
  order_id: string
  paid_cents: number
  refunded_cents: number
  items: Payment[]
}

export type Refund = { id: string; payment_id: string; amount_cents: number; reason: string }

export type RefundRequest = { amount_cents: number; reason: string }

export type SplitRequest =
  | { mode: 'equal'; people: number }
  | { mode: 'amount'; amounts_cents: number[] }
  | { mode: 'items'; groups: { label?: string; lines: LineQty[] }[] }

export type CompRequest = { reason: CompReason } & (
  | { kind: 'lines'; lines: LineQty[] }
  | { kind: 'percent'; percent: number }
  | { kind: 'amount'; amount_cents: number }
)

export type PaymentRequest = {
  method: 'cash' | 'card_terminal'
  amount_cents: number
  tendered_cents?: number
  split_part_id?: string
}

/** What a change came back with: done, or refused with the code of the API (never its text). */
export type Outcome<T> = { kind: 'done'; value: T } | { kind: 'refused'; code: string }

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
export const isText = (value: unknown) => typeof value === 'string'
export const isNumber = (value: unknown) => typeof value === 'number'
const isLines = (value: unknown) =>
  value === null ||
  (Array.isArray(value) && value.every((l) => isRecord(l) && isText(l.line_id) && isNumber(l.qty)))

const isLine = (row: unknown): row is BillLine =>
  isRecord(row) &&
  isText(row.id) &&
  isText(row.name) &&
  isNumber(row.qty) &&
  isNumber(row.price_cents)

const isPart = (row: unknown): row is SplitPart =>
  isRecord(row) &&
  isText(row.id) &&
  isNumber(row.position) &&
  (row.label === null || isText(row.label)) &&
  isNumber(row.amount_cents) &&
  isLines(row.lines) &&
  (row.payment_id === null || isText(row.payment_id))

const isSplit = (row: unknown): row is Split =>
  isRecord(row) &&
  isText(row.id) &&
  isText(row.mode) &&
  isNumber(row.total_cents) &&
  isText(row.status) &&
  Array.isArray(row.parts) &&
  row.parts.every(isPart)

const isComp = (row: unknown): row is Comp =>
  isRecord(row) &&
  isText(row.id) &&
  isText(row.kind) &&
  isNumber(row.amount_cents) &&
  isText(row.reason) &&
  isLines(row.lines)

const isPayment = (row: unknown): row is Payment =>
  isRecord(row) &&
  isText(row.id) &&
  isText(row.method) &&
  isNumber(row.amount_cents) &&
  isNumber(row.change_cents) &&
  isNumber(row.refunded_cents)

const isOrderPayments = (row: unknown): row is OrderPayments =>
  isRecord(row) &&
  isText(row.order_id) &&
  isNumber(row.paid_cents) &&
  isNumber(row.refunded_cents) &&
  Array.isArray(row.items) &&
  row.items.every(isPayment)

const isRefund = (row: unknown): row is Refund =>
  isRecord(row) &&
  isText(row.id) &&
  isText(row.payment_id) &&
  isNumber(row.amount_cents) &&
  isText(row.reason)

const isBill = (row: unknown): row is Bill =>
  isRecord(row) &&
  isText(row.order_id) &&
  isNumber(row.total_cents) &&
  isNumber(row.paid_cents) &&
  isNumber(row.comped_cents) &&
  isNumber(row.due_cents) &&
  Array.isArray(row.items) &&
  row.items.every(isLine) &&
  Array.isArray(row.comps) &&
  row.comps.every(isComp) &&
  (row.split === null || isSplit(row.split))

const path = (orderId: string, route: string) =>
  `/api/v1/orders/${encodeURIComponent(orderId)}/${route}`

export async function call(url: string, init: RequestInit): Promise<Response> {
  const response = await attempt(url, init)
  if (!(response instanceof Response)) throw new ApiError('network')
  return response
}

export const send = (method: string, key: string, body?: object): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
  ...(body ? { body: JSON.stringify(body) } : {}),
})

const REFUSED = [400, 404, 409, 422]

/** The code a refusal carries. A body that cannot be read counts as a validation error. */
async function refusalCode(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null)
  const error = isRecord(body) ? body.error : null
  return isRecord(error) && isText(error.code) ? String(error.code) : 'validation_error'
}

export async function change<T>(
  url: string,
  init: RequestInit,
  isValue: (row: unknown) => row is T,
  refusedStatuses: number[] = REFUSED,
): Promise<Outcome<T>> {
  const response = await call(url, init)
  if (refusedStatuses.includes(response.status))
    return { kind: 'refused', code: await refusalCode(response) }
  if (!response.ok) throw errorForStatus(response.status)
  const value: unknown = await response.json().catch(() => null)
  if (!isValue(value)) throw new ApiError('contract')
  return { kind: 'done', value }
}

/** What an order costs, what is paid and comped, what is left, with its lines and the open split. */
export async function loadBill(orderId: string): Promise<Bill> {
  const response = await call(path(orderId, 'bill'), { cache: 'no-store' })
  if (!response.ok) throw errorForStatus(response.status)
  const bill: unknown = await response.json().catch(() => null)
  if (!isBill(bill)) throw new ApiError('contract')
  return bill
}

/** Splits what is left to pay. The same key sent twice makes one split. */
export const createSplit = (orderId: string, request: SplitRequest, key: string) =>
  change(path(orderId, 'split'), send('POST', key, request), isSplit)

/** Cancels the open split while none of its parts is paid. */
export async function cancelSplit(orderId: string): Promise<Outcome<null>> {
  const response = await call(path(orderId, 'split'), { method: 'DELETE' })
  if (response.status === 204) return { kind: 'done', value: null }
  if (REFUSED.includes(response.status))
    return { kind: 'refused', code: await refusalCode(response) }
  throw errorForStatus(response.status)
}

/** Records a cash or card-terminal payment, of the whole bill or of one split part. */
export const payBill = (orderId: string, request: PaymentRequest, key: string) =>
  change(path(orderId, 'payments'), send('POST', key, request), isPayment)

/** Takes lines, a percent or an amount off what is left to pay. Needs payments.comp. */
export const giveComp = (orderId: string, request: CompRequest, key: string) =>
  change(path(orderId, 'comps'), send('POST', key, request), isComp)

/** The payments of an order with what was refunded of each. */
export async function loadPayments(orderId: string): Promise<OrderPayments> {
  const response = await call(path(orderId, 'payments'), { cache: 'no-store' })
  if (!response.ok) throw errorForStatus(response.status)
  const payments: unknown = await response.json().catch(() => null)
  if (!isOrderPayments(payments)) throw new ApiError('contract')
  return payments
}

/** Gives money back from a payment. Needs payments.refund. A 403 comes back as a refusal, to tell a lost permission from a PIN session that needs a new sign-in. */
export const refundPayment = (paymentId: string, request: RefundRequest, key: string) =>
  change(
    `/api/v1/payments/${encodeURIComponent(paymentId)}/refunds`,
    send('POST', key, request),
    isRefund,
    [...REFUSED, 403],
  )
