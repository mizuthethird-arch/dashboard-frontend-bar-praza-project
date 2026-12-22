import { ModifierNames } from '../../../shared/ModifierNames'
import type { TableOption, Ticket, TicketLine } from '../take-order/take-order-api'
import { ticketName } from '../take-order/ticket-name'
import { inKitchen, orderNumber } from './console-board'

const CHIP =
  'inline-flex items-center rounded-full border-[length:var(--line-ui)] border-ink px-3 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const BUTTON =
  'min-h-14 border-[length:var(--line-ui)] border-ink px-4 [font:var(--text-subheading)] disabled:opacity-40'

/** The bar, table and phone tickets of the console: the dishes sent to the kitchen, served one by one, and the bill. */
export function TicketsBoard({
  tickets,
  tables,
  canServe,
  canCharge,
  disabled,
  onServe,
  onCharge,
}: {
  tickets: Ticket[]
  tables: TableOption[]
  canServe: boolean
  canCharge: boolean
  disabled: boolean
  onServe: (ticket: Ticket, line: TicketLine) => void
  onCharge: (ticket: Ticket) => void
}) {
  return (
    <section aria-label="Mesas y barra" className="flex flex-col gap-3 p-4 pb-0">
      <h2 className="border-b-[length:var(--line-bold)] border-ink pb-2 [font:var(--text-band-label)] uppercase">
        Mesas y barra
      </h2>
      <div className="grid items-start gap-4 md:grid-cols-3">
        {tickets.map((ticket) => {
          const number = orderNumber(ticket.number)
          return (
            <article
              key={ticket.id}
              aria-label={`Cuenta ${number}`}
              className="flex flex-col gap-3 border-[length:var(--line-ui)] border-ink bg-paper p-4"
            >
              <header className="flex flex-wrap items-center gap-3">
                <span className="[font:var(--text-display-m)]">{number}</span>
                <span className={CHIP}>{ticketName(ticket, tables)}</span>
              </header>
              <ul className="flex flex-col gap-3 [font:var(--text-subheading)]">
                {ticket.lines.filter(inKitchen).map((line) => (
                  <li key={line.id} className="flex flex-wrap items-center gap-3">
                    <span className="min-w-0 grow">
                      <b className="tabular-nums">{line.qty}×</b> {line.name}
                      <ModifierNames modifiers={line.modifiers} />
                      {line.note && (
                        <small className="mt-1 block border-[length:var(--line-hair)] border-dashed border-ink px-3 py-2 [font:var(--text-small)]">
                          {line.note}
                        </small>
                      )}
                    </span>
                    {line.served_at ? (
                      <span className="[font:var(--text-caption)] uppercase">Servido</span>
                    ) : (
                      canServe && (
                        <button
                          type="button"
                          aria-label={`Marcar servido: ${line.name}`}
                          disabled={disabled}
                          onClick={() => onServe(ticket, line)}
                          className={`${BUTTON} bg-naranja text-on-naranja shadow-block`}
                        >
                          Servir
                        </button>
                      )
                    )}
                  </li>
                ))}
              </ul>
              {canCharge && (
                <button
                  type="button"
                  aria-label={`Cobrar cuenta ${number}`}
                  onClick={() => onCharge(ticket)}
                  className={`${BUTTON} w-full bg-paper`}
                >
                  Cobrar
                </button>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
