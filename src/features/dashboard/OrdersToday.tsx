import { Link } from 'react-router'
import type { OrderRow, OrderStatus } from './api/contracts'
import type { ApiError } from './api/client'
import { CONSOLE_ROUTE } from '../auth/routes'
import { Block, BlockFailure, Skeleton } from './blocks'
import { euro, hourMinute } from './format'

const STATUS: Record<OrderStatus, { label: string; className: string }> = {
  new: { label: 'NUEVO', className: 'bg-naranja text-on-naranja' },
  preparing: {
    label: 'PREPARANDO',
    className: 'border-[length:var(--line-hair)] border-ink text-ink',
  },
  ready: { label: 'LISTO', className: 'bg-olive text-paper' },
  collected: { label: 'Recogido', className: 'text-ink-muted' },
  open: {
    label: 'ABIERTO',
    className: 'border-[length:var(--line-hair)] border-ink text-ink',
  },
  paid: { label: 'Pagado', className: 'text-ink-muted' },
  cancelled: { label: 'Cancelado', className: 'text-vino' },
}

const PLAIN: readonly OrderStatus[] = ['collected', 'paid', 'cancelled']

const COLUMNS = ['Nº', 'Cliente', 'Recogida', 'Artículos', 'Total', 'Estado'] as const

export function Badge({ status }: { status: OrderStatus }) {
  const { label, className } = STATUS[status]
  if (PLAIN.includes(status)) return <span className={className}>{label}</span>
  return (
    <span
      className={`inline-block px-2 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${className}`}
    >
      {label}
    </span>
  )
}

function Pickup({ order }: { order: OrderRow }) {
  if (order.pickupAt === null) return <span>Sin hora</span>
  const time = hourMinute(order.pickupAt)
  if (!order.isLate) return <span>{time}</span>
  return (
    <span>
      {time} · <span className="text-vino">retrasado</span>
    </span>
  )
}

/**
 * The day's orders, live. A native table: from the desktop breakpoint it lays out as columns; below
 * it each row wraps into a card, and the column names stay in the table for assistive technology.
 */
export function OrdersToday({
  orders,
  error,
  loading,
  onRetry,
}: {
  orders: OrderRow[] | undefined
  error: ApiError | undefined
  loading: boolean
  onRetry: () => void
}) {
  return (
    <Block
      id="pedidos-hoy"
      title="Pedidos de hoy"
      busy={loading}
      action={
        <Link to={CONSOLE_ROUTE} className="[font:var(--text-price)] underline underline-offset-2">
          Abrir consola
        </Link>
      }
    >
      {!orders && error && (
        <BlockFailure
          error={error}
          forbidden="No tienes permiso para ver los pedidos."
          onRetry={onRetry}
        />
      )}
      {!orders && !error && <Skeleton lines={5} />}
      {orders && orders.length === 0 && (
        <p className="[font:var(--text-body)]">Aún no hay pedidos hoy</p>
      )}
      {orders && orders.length > 0 && (
        <table
          aria-labelledby="pedidos-hoy"
          className="block w-full xl:table [font:var(--text-body)]"
        >
          <thead className="sr-only xl:not-sr-only xl:table-header-group">
            <tr className="xl:table-row">
              {COLUMNS.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className="pb-2 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] text-ink-muted uppercase"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block xl:table-row-group">
            {orders.map((order) => (
              <tr
                key={order.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-ink py-3 xl:table-row xl:py-0"
              >
                <th
                  scope="row"
                  className="text-left [font:var(--text-price)] xl:table-cell xl:py-3"
                >
                  #{order.number}
                </th>
                <td className="min-w-0 truncate xl:table-cell xl:py-3">
                  {order.customerName ?? 'Sin nombre'}
                </td>
                <td className="basis-full text-ink-muted xl:table-cell xl:basis-auto xl:py-3 xl:text-ink">
                  <Pickup order={order} />
                </td>
                <td className="text-ink-muted xl:table-cell xl:py-3 xl:text-ink">
                  {order.itemsCount}{' '}
                  <span className="xl:hidden">
                    {order.itemsCount === 1 ? 'artículo' : 'artículos'}
                  </span>
                </td>
                <td className="ml-auto [font:var(--text-price)] xl:table-cell xl:ml-0 xl:py-3">
                  {euro(order.totalCents)}
                </td>
                <td className="xl:table-cell xl:py-3">
                  <Badge status={order.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Block>
  )
}
