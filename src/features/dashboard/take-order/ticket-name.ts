import type { TableOption, Ticket } from './take-order-api'

/** What staff call a ticket: its table, the bar, or who phoned. */
export function ticketName(ticket: Ticket, tables: TableOption[]): string {
  if (ticket.channel === 'bar') return 'Barra'
  if (ticket.channel === 'phone') {
    return ticket.customer_name ? `Teléfono · ${ticket.customer_name}` : 'Teléfono'
  }
  return tables.find((table) => table.id === ticket.table_id)?.label ?? 'Mesa'
}
