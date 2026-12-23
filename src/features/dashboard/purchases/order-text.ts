import type { TagTone } from '../Tag'
import { quantityText } from '../stock/quantity'
import type { OrderLine, PurchaseOrder, SendChannel } from './purchases-api'

export const FORBIDDEN = 'No tienes permiso para ver las compras.'

const CHANNELS: Record<SendChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
  manual: 'A mano',
}

/** The number of an order as the bar reads it: PC-0031. */
export const orderCode = ({ number }: PurchaseOrder) => `PC-${String(number).padStart(4, '0')}`

/** What was ordered in one line: "Pulpo 8 kg, Zamburiñas 2 kg". */
export const linesText = ({ lines }: PurchaseOrder) =>
  lines.map((line) => `${line.name} ${quantityText(line.quantity_milli, line.unit)}`).join(', ')

const isDifferent = (line: OrderLine) =>
  line.received_milli !== line.quantity_milli || line.price_changed

/** The cost of the order in cents, of what came once it is received. Null when a price is missing. */
export function orderTotal({ status, lines }: PurchaseOrder): number | null {
  let total = 0
  for (const line of lines) {
    const received = status === 'received'
    const price = received ? (line.received_price_cents ?? line.price_cents) : line.price_cents
    if (price === null || line.pack_quantity_milli === null) return null
    const quantity = received ? line.received_milli : line.quantity_milli
    total += (quantity / line.pack_quantity_milli) * price
  }
  return Math.round(total)
}

export function orderState(order: PurchaseOrder): { tone: TagTone; words: string } {
  if (order.status === 'draft') return { tone: 'off', words: 'Borrador' }
  if (order.status === 'partially_received') return { tone: 'warn', words: 'Recibido en parte' }
  if (order.status === 'sent') {
    const channel = order.sent_channel && CHANNELS[order.sent_channel]
    return { tone: 'warn', words: channel ? `Enviado · ${channel}` : 'Enviado' }
  }
  return order.lines.some(isDifferent)
    ? { tone: 'late', words: 'Recibido con diferencias' }
    : { tone: 'ok', words: 'Recibido' }
}

const dayFormat = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
})

/** The delivery day as "sáb 22". */
export const deliveryDay = (date: string | null) =>
  date === null ? '—' : dayFormat.format(new Date(`${date}T12:00:00Z`)).replace(/[.,]/g, '')
