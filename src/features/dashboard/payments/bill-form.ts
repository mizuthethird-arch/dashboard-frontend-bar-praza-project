import { formatEuros, parseEuros } from '../../catalog/dish-form'
import type { Bill, BillLine, CompReason, LineQty, Payment } from './bill-api'

export { parseEuros }

export const MIN_PEOPLE = 2
export const MAX_PEOPLE = 12

/** Whole cents as euros for the screen, such as 12,50 €. */
export const euros = (cents: number) => `${formatEuros(cents)} €`

export const REASONS: { value: CompReason; label: string }[] = [
  { value: 'regular_customer', label: 'Cliente habitual' },
  { value: 'long_wait', label: 'Espera larga' },
  { value: 'bar_error', label: 'Error del bar' },
  { value: 'staff', label: 'Personal' },
]

const REFUSALS: Record<string, string> = {
  split_in_progress: 'Ya hay una parte cobrada: la división no se puede cambiar.',
  split_open: 'Hay una división abierta. Cobra sus partes o cancélala antes.',
  part_paid: 'Esa parte ya está cobrada.',
  no_open_shift: 'Abre el turno antes de cobrar.',
  not_found: 'Ya no existe. Cierra y vuelve a abrir la cuenta.',
  order_total_unavailable: 'No se pudo comprobar el pedido. Inténtalo de nuevo.',
  validation_error: 'Revisa los importes: no cuadran con lo que queda por cobrar.',
}

/** The words for a refusal code. A code the page does not know gets the generic words. */
export const refusalText = (code: string) =>
  REFUSALS[code] ?? 'No se pudo hacer. Inténtalo de nuevo.'

const REFUND_REFUSALS: Record<string, string> = {
  forbidden: 'Solo el propietario puede reembolsar.',
  reauth_required: 'Para reembolsar, vuelve a iniciar sesión con tu contraseña.',
  not_found: 'Ese cobro ya no existe. Cierra y vuelve a abrir la cuenta.',
  validation_error: 'Revisa el importe y el motivo: no puede pasar de lo que queda por reembolsar.',
}

/** The words for the refusal of a refund. A code the page does not know gets the generic words. */
export const refundRefusalText = (code: string) =>
  REFUND_REFUSALS[code] ?? 'No se pudo hacer. Inténtalo de nuevo.'

/** What is left to give back of a payment. */
export const refundable = (payment: Pick<Payment, 'amount_cents' | 'refunded_cents'>) =>
  payment.amount_cents - payment.refunded_cents

const METHOD_LABELS: Record<string, string> = {
  cash: 'Efectivo',
  card_terminal: 'Tarjeta',
  gift_card: 'Tarjeta regalo',
}

/** How a payment was made. The web has several ways and the bar only needs to know it was there. */
export const methodLabel = (method: string) => METHOD_LABELS[method] ?? 'Pago en la web'

export const MIN_REASON = 3
export const MAX_REASON = 200

/** "Cuenta A" for the first account of a split by dishes, "Cuenta B" for the second. */
export const accountLabel = (index: number) => `Cuenta ${String.fromCharCode(65 + index)}`

/** "Parte 2" for an equal or by-amount split part, its account name for a split by dishes. */
export const partLabel = (part: { position: number; label: string | null }) =>
  part.label ?? `Parte ${part.position}`

/** What each person pays and the cents the first part carries because the division is not exact. */
export function equalPreview(dueCents: number, people: number): { each: number; extra: number } {
  const each = Math.floor(dueCents / people)
  return { each, extra: dueCents - each * people }
}

/** One entry per unit of a line, so each unit can go to its own account. */
export type Unit = {
  key: string
  line_id: string
  name: string
  price_cents: number
  ordinal: number
}

export const unitsOf = (items: BillLine[]): Unit[] =>
  items.flatMap((line) =>
    Array.from({ length: line.qty }, (_, index) => ({
      key: `${line.id}:${String(index)}`,
      line_id: line.id,
      name: line.name,
      price_cents: line.price_cents,
      ordinal: index + 1,
    })),
  )

/** The groups of a split by dishes: one per account, with how many units of each line it holds. */
export function groupsFrom(units: Unit[], accountOf: number[], accounts: number) {
  return Array.from({ length: accounts }, (_, account) => {
    const counts = new Map<string, number>()
    units.forEach((unit, index) => {
      if (accountOf[index] === account)
        counts.set(unit.line_id, (counts.get(unit.line_id) ?? 0) + 1)
    })
    const lines: LineQty[] = [...counts].map(([line_id, qty]) => ({ line_id, qty }))
    return { label: accountLabel(account), lines }
  })
}

/** What an account of a split by dishes costs. */
export const accountTotal = (units: Unit[], accountOf: number[], account: number) =>
  units.reduce((sum, unit, index) => sum + (accountOf[index] === account ? unit.price_cents : 0), 0)

/** How many units of each line can still be comped: the ordered ones minus those comped before. */
export function compableLines(bill: Bill): (BillLine & { left: number })[] {
  const comped = new Map<string, number>()
  for (const comp of bill.comps) {
    for (const line of comp.lines ?? [])
      comped.set(line.line_id, (comped.get(line.line_id) ?? 0) + line.qty)
  }
  return bill.items
    .map((line) => ({ ...line, left: line.qty - (comped.get(line.id) ?? 0) }))
    .filter((line) => line.left > 0)
}

/** Reads a percent typed by hand: a whole number from 1 to 100, or null. */
export function parsePercent(text: string): number | null {
  if (!/^\d{1,3}$/.test(text.trim())) return null
  const value = Number(text.trim())
  return value >= 1 && value <= 100 ? value : null
}
