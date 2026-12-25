import { useContext, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { CUSTOMERS_ROUTE, LOGIN_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { whenText } from '../bar/audit-format'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { Tabs } from '../payments/Tabs'
import { DataRequestsTab } from './DataRequestsTab'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { useResource } from '../use-resource'
import {
  listPath,
  loadCustomer,
  loadCustomers,
  type Customer,
  type CustomerKind,
} from './customers-api'
import { phoneCards } from '../phone-cards'

const HEADINGS = ['Nombre', 'Tipo', 'Teléfono', 'Pedidos', 'Último pedido'] as const

const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const CAPTION = '[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const FORBIDDEN = 'No tienes permiso para ver los clientes.'
const KIND_LABELS: Record<CustomerKind, string> = { account: 'Cuenta', guest: 'Invitado' }

const nameOf = (customer: Customer) => customer.name ?? 'Sin nombre'

function CustomerTable({ items, onOpen }: { items: Customer[]; onOpen: (id: string) => void }) {
  return (
    <div
      role="region"
      aria-label="Lista de clientes"
      tabIndex={0}
      className="overflow-x-auto border-2 border-ink"
    >
      <table
        {...phoneCards(HEADINGS)}
        className="w-full min-w-[40rem] border-collapse [font:var(--text-small)]"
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
          {items.map((customer) => (
            <tr key={customer.id}>
              <td className={`${CELL} font-bold`}>{nameOf(customer)}</td>
              <td className={CELL}>{KIND_LABELS[customer.kind]}</td>
              <td className={`${CELL} tabular-nums`}>{customer.phone_masked ?? '—'}</td>
              <td className={`${CELL} tabular-nums`}>{customer.orders_count}</td>
              <td className={`${CELL} whitespace-nowrap`}>{whenText(customer.last_order_at)}</td>
              <td className={`${CELL} text-right`}>
                <button
                  type="button"
                  aria-label={`Ver ${nameOf(customer)}`}
                  onClick={() => onOpen(customer.id)}
                  className="min-h-11 border-2 border-ink px-3 whitespace-nowrap"
                >
                  Ver ficha
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CustomerDetailPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useResource(() => loadCustomer(id), id)
  if (detail.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />
  const customer = detail.data
  const title = customer ? `Ficha de ${nameOf(customer)}` : 'Ficha del cliente'

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-4 border-2 border-ink bg-paper-deep p-5 shadow-block"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="[font:var(--text-display-m)] uppercase">
          {customer ? nameOf(customer) : 'Cliente'}
        </h2>
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cerrar ficha
        </button>
      </div>
      {detail.error ? (
        <BlockFailure error={detail.error} forbidden={FORBIDDEN} onRetry={detail.reload} />
      ) : detail.loading ? (
        <Skeleton lines={4} />
      ) : !customer ? (
        <p>Este cliente ya no existe.</p>
      ) : (
        <>
          <p>{customer.kind === 'account' ? 'Cliente con cuenta' : 'Cliente invitado'}</p>
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className={CAPTION}>Pedidos</dt>
              <dd className="[font:var(--text-display-m)] tabular-nums">{customer.orders_count}</dd>
            </div>
            <div>
              <dt className={CAPTION}>Primer pedido</dt>
              <dd>{whenText(customer.first_order_at)}</dd>
            </div>
            <div>
              <dt className={CAPTION}>Último pedido</dt>
              <dd>{whenText(customer.last_order_at)}</dd>
            </div>
            <div>
              <dt className={CAPTION}>Teléfono</dt>
              <dd className="tabular-nums">{customer.phone_masked ?? '—'}</dd>
            </div>
            <div>
              <dt className={CAPTION}>Email</dt>
              <dd>{customer.email_masked ?? '—'}</dd>
            </div>
          </dl>
          <div className="flex flex-col gap-2">
            <h3 className={CAPTION}>Suele pedir</h3>
            {customer.usual_items.length === 0 ? (
              <p>Todavía no hay platos.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {customer.usual_items.map((item) => (
                  <li
                    key={item.variant_id}
                    className="flex justify-between gap-3 border-b border-ink py-1"
                  >
                    <span>{item.name}</span>
                    <span className="tabular-nums">×{item.qty}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  )
}

/** "Clientes": who orders at the bar, with masked phones, and the usual items of each one. */
export function CustomersPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const [kind, setKind] = useState<CustomerKind | ''>('')
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  const [cursors, setCursors] = useState<(string | null)[]>([null])
  const [open, setOpen] = useState<string | null>(null)
  const [tab, setTab] = useState<'customers' | 'requests'>('customers')
  const canPrivacy = me.data?.permissions.includes('customers.privacy') ?? false
  const cursor = cursors[cursors.length - 1] ?? null
  const query = { kind, q, cursor }
  const list = useResource(() => loadCustomers(query), listPath(query))

  if (list.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  const search = (event: FormEvent) => {
    event.preventDefault()
    setQ(typed)
    setCursors([null])
  }
  const page = list.data
  const empty = q.trim() ? `Ningún cliente con «${q.trim()}».` : 'Ningún cliente con estos filtros.'

  return (
    <StaffShell current={CUSTOMERS_ROUTE} me={me} compact={compact} needs="customers.view">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex min-w-0 flex-col gap-2">
          <p className={CAPTION}>Clientes · teléfonos ocultos por defecto</p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Clientes
          </h1>
        </div>
        {canPrivacy && (
          <Tabs
            label="Secciones de clientes"
            value={tab}
            options={[
              { value: 'customers', label: 'Clientes' },
              { value: 'requests', label: 'Solicitudes de datos' },
            ]}
            onChange={setTab}
          />
        )}
        {tab === 'requests' && canPrivacy ? (
          <DataRequestsTab />
        ) : (
          <>
            <form onSubmit={search} className="flex flex-wrap items-end gap-3">
              <label className={LABEL}>
                Tipo
                <select
                  value={kind}
                  onChange={(change) => {
                    setKind(change.target.value as CustomerKind | '')
                    setCursors([null])
                  }}
                  className={INPUT}
                >
                  <option value="">Todos</option>
                  <option value="account">Con cuenta</option>
                  <option value="guest">Invitados</option>
                </select>
              </label>
              <label className={`${LABEL} grow`}>
                Buscar por nombre o últimos 3 dígitos
                <input
                  value={typed}
                  maxLength={80}
                  onChange={(change) => setTyped(change.target.value)}
                  className={INPUT}
                />
              </label>
              <button type="submit" className={PRIMARY}>
                Buscar
              </button>
            </form>
            {open && <CustomerDetailPanel id={open} onClose={() => setOpen(null)} />}
            <Block id="clientes" title="Lista de clientes" busy={list.loading}>
              {page ? (
                page.items.length === 0 ? (
                  <div className="flex flex-col gap-1">
                    <p className="font-bold">{empty}</p>
                    <p className="[font:var(--text-small)]">
                      Los invitados solo aparecen si dejaron teléfono o email al pedir.
                    </p>
                  </div>
                ) : (
                  <CustomerTable items={page.items} onOpen={setOpen} />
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
          </>
        )}
      </main>
    </StaffShell>
  )
}
