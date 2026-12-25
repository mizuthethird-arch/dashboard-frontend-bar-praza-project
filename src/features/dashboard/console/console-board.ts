import type {
  ConsoleBoard,
  ConsoleCard,
  ConsoleStatus,
  MoveTarget,
} from '../../../shared/api/console'
import type { Ticket, TicketLine } from '../take-order/take-order-api'

const CHANNELS: Record<string, string> = {
  app: 'App',
  bar: 'Barra',
  table: 'Mesa',
  phone: 'Teléfono',
  whatsapp: 'WhatsApp',
  glovo: 'Glovo',
  uber_eats: 'Uber Eats',
  just_eat: 'Just Eat',
}

const MOVES: Record<ConsoleStatus, { to: MoveTarget; label: string }> = {
  new: { to: 'preparing', label: 'Empezar a preparar' },
  preparing: { to: 'ready', label: 'Marcar listo' },
  ready: { to: 'collected', label: 'Entregado' },
}

const clock = new Intl.DateTimeFormat('es-ES', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Madrid',
})

/** A time of day in Madrid, such as 21:35. */
export const madridTime = (iso: string | Date) => clock.format(new Date(iso))

export const channelLabel = (channel: string) => CHANNELS[channel] ?? channel

/** "#44" for an app order number, the ticket code (such as B-12) as it is. */
export const orderNumber = (number: string) => (/^\d+$/.test(number) ? `#${number}` : number)

export function pickupText(card: ConsoleCard): string {
  if (card.is_asap || card.pickup_at === null) return 'Lo antes posible'
  return `Recoger ${madridTime(card.pickup_at)}`
}

export const nextMove = (status: ConsoleStatus) => MOVES[status]

/** The board after a card moves: to the end of its next column, or off the board once collected. */
export function moveCard(board: ConsoleBoard, id: string, to: MoveTarget): ConsoleBoard {
  const card = [...board.new, ...board.preparing, ...board.ready].find((c) => c.id === id)
  if (!card) return board
  const without = (column: ConsoleCard[]) => column.filter((c) => c.id !== id)
  const next: ConsoleBoard = {
    ...board,
    new: without(board.new),
    preparing: without(board.preparing),
    ready: without(board.ready),
  }
  if (to !== 'collected') next[to] = [...next[to], { ...card, status: to }]
  return next
}

/** The board with the new orders named in `lateIds` flagged late: the alert says so before the next reload does. */
export function markLate(board: ConsoleBoard, lateIds: ReadonlySet<string>): ConsoleBoard {
  if (lateIds.size === 0) return board
  return {
    ...board,
    new: board.new.map((card) => (lateIds.has(card.id) ? { ...card, late: true } : card)),
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export type Pause = { paused: boolean; until: string | null }

/** The pause a venue.status event describes, or undefined for data that breaks the contract. */
export function venuePause(data: unknown): Pause | undefined {
  if (!isRecord(data) || typeof data.accepting_orders !== 'boolean') return undefined
  const until = typeof data.paused_until === 'string' ? data.paused_until : null
  return { paused: !data.accepting_orders, until }
}

/** The sold-out product ids after a menu.availability event. */
export function soldOutChange(soldOut: string[], data: unknown): string[] {
  if (!isRecord(data) || typeof data.product_id !== 'string') return soldOut
  const others = soldOut.filter((id) => id !== data.product_id)
  return data.is_available === false ? [...others, data.product_id] : others
}

const PRINT_FAULTS: Record<string, string> = {
  paper_out: 'sin papel',
  printer_offline: 'sin conexión',
  bridge_offline: 'sin conexión',
}

/** What to tell the bar about a print.failed event, or undefined for data that breaks the contract. */
export function printerWarning(data: unknown): string | undefined {
  if (!isRecord(data) || typeof data.error !== 'string') return undefined
  const { printer_name: name, pending_jobs: pending } = data
  const printer = typeof name === 'string' ? `Impresora de ${name.toLowerCase()}` : 'Impresora'
  const text = `${printer} ${PRINT_FAULTS[data.error] ?? 'con un fallo'}`
  if (typeof pending !== 'number') return text
  return `${text} · ${pending} ${pending === 1 ? 'comanda' : 'comandas'} sin imprimir`
}

export const inKitchen = (line: TicketLine) => line.sent_at !== null && line.voided_at === null

/** The tickets with dishes in the kitchen, oldest first. */
export const kitchenTickets = (tickets: Ticket[]) =>
  tickets.filter((ticket) => ticket.lines.some(inKitchen)).reverse()

const CALLS: Record<string, string> = {
  waiter: 'llama al camarero',
  bill: 'pide la cuenta',
}

/** What a table wants, such as "Mesa 4: pide la cuenta". Undefined for data that cannot be read. */
export function tableCall(data: unknown): { text: string } | undefined {
  if (typeof data !== 'object' || data === null) return undefined
  const { table_label: label, kind } = data as { table_label?: unknown; kind?: unknown }
  if (typeof label !== 'string' || typeof kind !== 'string' || !Object.hasOwn(CALLS, kind))
    return undefined
  const table = /^mesa\b/i.test(label) ? label : `Mesa ${label}`
  return { text: `${table}: ${CALLS[kind]}` }
}
