import { ApiError, errorForStatus } from './errors'
import { attempt } from './http'

/** The column of an order on the console (ConsoleCard.status in the ordering contract). */
export type ConsoleStatus = 'new' | 'preparing' | 'ready'

/** Where a one-tap move sends an order (StatusMove.to in the ordering contract). */
export type MoveTarget = 'preparing' | 'ready' | 'collected'

export type ConsoleLine = {
  name: string
  qty: number
  note: string | null
  modifiers?: { name: string }[]
}

export type ConsoleCard = {
  id: string
  number: string
  channel: string
  status: ConsoleStatus
  customer_name: string | null
  is_asap: boolean
  pickup_at: string | null
  placed_at: string
  total_cents: number
  minutes_waiting: number
  late: boolean
  /** The table of an order placed from its QR. */
  table_label: string | null
  lines: ConsoleLine[]
}

export type ConsoleBoard = {
  business_date: string
  new: ConsoleCard[]
  preparing: ConsoleCard[]
  ready: ConsoleCard[]
}

const STATUSES: readonly string[] = ['new', 'preparing', 'ready']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function isLine(value: unknown): value is ConsoleLine {
  return isRecord(value) && typeof value.name === 'string' && typeof value.qty === 'number'
}

function isCard(value: unknown): value is ConsoleCard {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.number === 'string' &&
    typeof value.channel === 'string' &&
    STATUSES.includes(value.status as string) &&
    typeof value.minutes_waiting === 'number' &&
    typeof value.late === 'boolean' &&
    Array.isArray(value.lines) &&
    value.lines.every(isLine)
  )
}

const isColumn = (value: unknown) => Array.isArray(value) && value.every(isCard)

/** Today's board of GET /console/orders: new, preparing and ready orders, oldest first. */
export async function loadBoard(): Promise<ConsoleBoard> {
  const response = await attempt('/api/v1/console/orders', { cache: 'no-store' })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (!response.ok) throw errorForStatus(response.status)
  const body: unknown = await response.json()
  if (
    !isRecord(body) ||
    !isColumn(body.new) ||
    !isColumn(body.preparing) ||
    !isColumn(body.ready)
  ) {
    throw new ApiError('contract')
  }
  return body as ConsoleBoard
}

/**
 * Moves an order one step with POST /orders/{id}/status. Answers "conflict" when the order was
 * already moved somewhere else (409), and throws for any other failure.
 */
export async function moveOrder(
  id: string,
  to: MoveTarget,
  idempotencyKey: string,
): Promise<'moved' | 'conflict'> {
  const response = await attempt(`/api/v1/orders/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    body: JSON.stringify({ to }),
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 409) return 'conflict'
  if (!response.ok) throw errorForStatus(response.status)
  return 'moved'
}
