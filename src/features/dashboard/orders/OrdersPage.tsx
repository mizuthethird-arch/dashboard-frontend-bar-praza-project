import { useContext, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, ORDERS_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { euro, hourMinute } from '../format'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { Badge } from '../OrdersToday'
import { SectionPage } from '../sections/SectionPage'
import { useLiveResource } from '../use-live-resource'
import { useResource } from '../use-resource'
import { OrderDetail } from './OrderDetail'
import { listPath, loadOrders, type OrderItem, type Period } from './orders-api'
import { phoneCards } from '../phone-cards'

const HEADINGS = ['Nº', 'Cliente', 'Recogida', 'Artículos', 'Total', 'Estado'] as const

const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const FORBIDDEN = 'No tienes permiso para ver los pedidos.'
const PERIODS: readonly { value: Period; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'yesterday', label: 'Ayer' },
  { value: 'last_7_days', label: 'Últimos 7 días' },
]

function OrderTable({ items, onOpen }: { items: OrderItem[]; onOpen: (id: string) => void }) {
  return (
    <div
      role="region"
      aria-label="Tabla de pedidos"
      tabIndex={0}
      className="overflow-x-auto border-2 border-ink"
    >
      <table
        {...phoneCards(HEADINGS)}
        className="w-full min-w-[44rem] border-collapse [font:var(--text-small)]"
      >
        <thead>
          <tr>
            {HEADINGS.map((heading) => (
              <th key={heading} scope="col" className={HEAD}>
                {heading}
              </th>
            ))}
            <th className={HEAD}>
              <span className="sr-only">Ver</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((order) => (
            <tr key={order.id}>
              <td className={`${CELL} font-bold tabular-nums`}>{order.number}</td>
              <td className={CELL}>{order.customer_name ?? 'Sin nombre'}</td>
              <td className={`${CELL} tabular-nums`}>
                {order.pickup_at ? hourMinute(order.pickup_at) : 'Sin hora'}
              </td>
              <td className={CELL}>{order.items_summary}</td>
              <td className={`${CELL} whitespace-nowrap tabular-nums`}>
                {euro(order.total_cents)}
              </td>
              <td className={CELL}>
                <Badge status={order.status} />
              </td>
              <td className={`${CELL} text-right`}>
                <button
                  type="button"
                  aria-label={`Ver pedido ${order.number}`}
                  onClick={() => onOpen(order.id)}
                  className="min-h-11 border-2 border-ink px-3 whitespace-nowrap"
                >
                  Ver
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Pedidos: find any order by number or name, open it, and cancel it with a reason when allowed. */
export function OrdersPage() {
  const { api } = useContext(DashboardServices)
  const me = useLiveResource(() => api.me())
  const [period, setPeriod] = useState<Period>('today')
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  const [cursors, setCursors] = useState<(string | null)[]>([null])
  const [open, setOpen] = useState<string | null>(null)
  const cursor = cursors[cursors.length - 1] ?? null
  const query = { period, q, cursor }
  const list = useResource(() => loadOrders(query), listPath(query))
  const canAsk = me.data?.permissions.includes('orders.take') ?? false
  const canCancel = me.data?.permissions.includes('orders.cancel') ?? false

  if (list.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  const search = (event: FormEvent) => {
    event.preventDefault()
    setQ(typed)
    setCursors([null])
  }
  const page = list.data
  const empty = q.trim() ? `Ningún pedido con «${q.trim()}».` : 'No hay pedidos en estas fechas.'

  return (
    <SectionPage
      route={ORDERS_ROUTE}
      needs="orders.view"
      caption="Buscar y revisar"
      title="Pedidos"
    >
      <form onSubmit={search} className="flex flex-wrap items-end gap-3">
        <label className={LABEL}>
          Fecha
          <select
            value={period}
            onChange={(change) => {
              setPeriod(change.target.value as Period)
              setCursors([null])
            }}
            className={INPUT}
          >
            {PERIODS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className={`${LABEL} grow`}>
          Buscar por número o nombre
          <input
            value={typed}
            maxLength={60}
            onChange={(change) => setTyped(change.target.value)}
            className={INPUT}
          />
        </label>
        <button type="submit" className={PRIMARY}>
          Buscar
        </button>
      </form>
      {open && (
        <OrderDetail
          id={open}
          canCancel={canCancel}
          canAsk={canAsk}
          onClose={() => setOpen(null)}
          onChanged={list.reload}
        />
      )}
      <Block id="pedidos" title="Lista de pedidos" busy={list.loading}>
        {page ? (
          page.items.length === 0 ? (
            <p className="font-bold">{empty}</p>
          ) : (
            <OrderTable items={page.items} onOpen={setOpen} />
          )
        ) : list.error ? (
          <BlockFailure error={list.error} forbidden={FORBIDDEN} onRetry={list.reload} />
        ) : (
          <Skeleton lines={4} />
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={cursors.length === 1}
            onClick={() => setCursors(cursors.slice(0, -1))}
            className={SECONDARY}
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={!page?.next_cursor}
            onClick={() => setCursors([...cursors, page?.next_cursor ?? null])}
            className={SECONDARY}
          >
            Siguiente
          </button>
        </div>
      </Block>
    </SectionPage>
  )
}
