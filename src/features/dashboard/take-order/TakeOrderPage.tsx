import { useContext, useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, TAKE_ORDER_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { euro } from '../format'
import { SECONDARY } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { useResource } from '../use-resource'
import { NewTicketForm } from './NewTicketForm'
import { loadTables, loadTickets, type TableOption, type Ticket } from './take-order-api'
import { TicketPanel } from './TicketPanel'

const FORBIDDEN = 'No tienes permiso para tomar pedidos.'

function ticketName(ticket: Ticket, tables: TableOption[]): string {
  if (ticket.channel === 'bar') return 'Barra'
  if (ticket.channel === 'phone') {
    return ticket.customer_name ? `Teléfono · ${ticket.customer_name}` : 'Teléfono'
  }
  return tables.find((table) => table.id === ticket.table_id)?.label ?? 'Mesa'
}

/** Tomar pedido: the floor's phone screen to open tickets, add dishes, send them to the kitchen and serve. */
export function TakeOrderPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const tickets = useResource(() => loadTickets())
  const tables = useResource(() => loadTables())
  const [openId, setOpenId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [expired, setExpired] = useState(false)

  if (expired || tickets.error?.kind === 'unauthorized')
    return <Navigate to={LOGIN_ROUTE} replace />

  const list = tickets.data ?? []
  const options = tables.data ?? []
  const open = list.find((ticket) => ticket.id === openId)
  const canServe = me.data?.permissions.includes('console.status') ?? false

  const replace = (next: Ticket) => {
    const exists = list.some((ticket) => ticket.id === next.id)
    tickets.update(
      exists ? list.map((ticket) => (ticket.id === next.id ? next : ticket)) : [next, ...list],
    )
  }
  const opened = (ticket: Ticket) => {
    replace(ticket)
    setOpenId(ticket.id)
    setNotice('')
  }
  const closed = () => {
    setOpenId(null)
    setNotice('La cuenta ya está cerrada.')
    tickets.reload()
  }

  return (
    <StaffShell current={TAKE_ORDER_ROUTE} me={me} compact={compact} needs="orders.take">
      <main className="relative mx-auto flex min-h-0 w-full max-w-xl min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            Salón · móvil
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Tomar pedido
          </h1>
        </div>
        {notice && (
          <p role="status" className="border-2 border-ink bg-paper-deep p-3 font-bold">
            {notice}
          </p>
        )}
        {open ? (
          <TicketPanel
            key={open.id}
            ticket={open}
            canServe={canServe}
            onChange={replace}
            onClosed={closed}
            onBack={() => setOpenId(null)}
            onExpired={() => setExpired(true)}
          />
        ) : (
          <>
            <Block id="nuevo" title="Nuevo pedido">
              <NewTicketForm
                tables={options}
                tablesFailed={Boolean(tables.error)}
                onOpened={opened}
                onExpired={() => setExpired(true)}
              />
            </Block>
            <Block id="abiertas" title="Cuentas abiertas" busy={tickets.loading}>
              {tickets.data ? (
                list.length === 0 ? (
                  <p>No hay cuentas abiertas.</p>
                ) : (
                  <ul className="flex flex-col">
                    {list.map((ticket) => (
                      <li
                        key={ticket.id}
                        className="flex flex-wrap items-center gap-3 border-b border-ink py-2"
                      >
                        <b className="tabular-nums">{`#${ticket.number}`}</b>
                        <span className="min-w-0 grow">{ticketName(ticket, options)}</span>
                        <span className="tabular-nums">{euro(ticket.total_cents)}</span>
                        <button
                          type="button"
                          aria-label={`Ver cuenta #${ticket.number}`}
                          onClick={() => setOpenId(ticket.id)}
                          className={SECONDARY}
                        >
                          Ver
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              ) : tickets.error ? (
                <BlockFailure
                  error={tickets.error}
                  forbidden={FORBIDDEN}
                  onRetry={tickets.reload}
                />
              ) : (
                <Skeleton lines={3} />
              )}
            </Block>
          </>
        )}
      </main>
    </StaffShell>
  )
}
