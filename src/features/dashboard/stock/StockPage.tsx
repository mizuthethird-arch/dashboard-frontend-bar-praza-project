import { useContext, useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, STOCK_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { useResource } from '../use-resource'
import { CountTab } from './CountTab'
import { ItemForm } from './ItemForm'
import { MovementForm } from './MovementForm'
import { MovementsTab } from './MovementsTab'
import { CAPTION, CELL, FORBIDDEN, HEAD } from './parts'
import { quantityText } from './quantity'
import { ShoppingTab } from './ShoppingTab'
import { loadStock, loadSuppliers, type StockItem, type Supplier } from './stock-api'
import { levelOf, type LevelTone } from './stock-level'
import { SupplierForm } from './SupplierForm'

type Tab = 'inventory' | 'movements' | 'count' | 'shopping' | 'suppliers'

const NEEDS = ['stock.adjust', 'stock.manage']

const TAG: Record<LevelTone, string> = {
  low: 'bg-naranja text-on-naranja border-ink',
  tight: 'bg-paper-deep text-naranja-text border-naranja-text',
  ok: 'bg-olive text-paper border-ink',
  off: 'bg-paper-deep text-ink-muted border-ink-muted',
}

const FILL: Record<LevelTone, string> = {
  low: 'bg-vino',
  tight: 'bg-naranja',
  ok: 'bg-olive',
  off: '',
}

function LevelCells({ item }: { item: StockItem }) {
  const level = levelOf(item)
  return (
    <>
      <td className={CELL}>
        {level.percent !== null && (
          <span aria-hidden="true" className="inline-block h-2.5 w-28 border-2 border-ink bg-paper">
            <span
              className={`block h-full ${FILL[level.tone]}`}
              style={{ width: `${String(level.percent)}%` }}
            />
          </span>
        )}
      </td>
      <td className={CELL}>
        <span
          className={`inline-block rounded-full border-2 px-2.5 py-1 whitespace-nowrap [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${TAG[level.tone]}`}
        >
          {level.state}
        </span>
      </td>
    </>
  )
}

function Table({ headings, children }: { headings: string[]; children: React.ReactNode }) {
  return (
    <div
      role="region"
      aria-label={headings[0]}
      tabIndex={0}
      className="overflow-x-auto border-2 border-ink"
    >
      <table className="w-full min-w-[40rem] border-collapse [font:var(--text-small)]">
        <thead>
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className={HEAD}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

const ROW_BUTTON = 'min-h-11 border-2 border-ink px-3 whitespace-nowrap'

function InventoryTable({
  items,
  onMove,
  onEdit,
}: {
  items: StockItem[]
  onMove: (item: StockItem) => void
  onEdit: ((item: StockItem) => void) | null
}) {
  return (
    <Table headings={['Artículo', 'Hay', 'Mínimo', 'Nivel', 'Estado', 'Se usa en', 'Acciones']}>
      {items.map((item) => (
        <tr key={item.id}>
          <td className={`${CELL} font-bold`}>
            {onEdit ? (
              <button
                type="button"
                aria-label={`Editar ${item.name}`}
                onClick={() => onEdit(item)}
                className="min-h-11 text-left font-bold text-naranja-text underline underline-offset-3"
              >
                {item.name}
              </button>
            ) : (
              item.name
            )}
          </td>
          <td className={`${CELL} tabular-nums`}>{quantityText(item.on_hand_milli, item.unit)}</td>
          <td className={`${CELL} tabular-nums`}>
            {quantityText(item.min_level_milli, item.unit)}
          </td>
          <LevelCells item={item} />
          <td className={CELL}>{item.used_in.length ? item.used_in.join(', ') : '—'}</td>
          <td className={`${CELL} text-right`}>
            {item.tracking && item.archived_at === null && (
              <button
                type="button"
                aria-label={`Movimiento de ${item.name}`}
                onClick={() => onMove(item)}
                className={ROW_BUTTON}
              >
                Movimiento
              </button>
            )}
          </td>
        </tr>
      ))}
    </Table>
  )
}

function SupplierTable({ items }: { items: Supplier[] }) {
  return (
    <Table headings={['Proveedor', 'Teléfono', 'Correo', 'Notas']}>
      {items.map((supplier) => (
        <tr key={supplier.id}>
          <td className={`${CELL} font-bold`}>{supplier.name}</td>
          <td className={`${CELL} tabular-nums`}>{supplier.phone ?? '—'}</td>
          <td className={CELL}>{supplier.email ?? '—'}</td>
          <td className={CELL}>{supplier.notes ?? '—'}</td>
        </tr>
      ))}
    </Table>
  )
}

/** "Stock": the stock items with their levels and minimums, and the suppliers of the bar. */
export function StockPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const [tab, setTab] = useState<Tab>('inventory')
  const [onlyBelow, setOnlyBelow] = useState(false)
  const [editing, setEditing] = useState<StockItem | 'new' | null>(null)
  const [addingSupplier, setAddingSupplier] = useState(false)
  const [moving, setMoving] = useState<StockItem | null>(null)
  const [saved, setSaved] = useState('')
  const [movementsVersion, setMovementsVersion] = useState(0)
  const stock = useResource(() => loadStock(), 'stock')
  const suppliers = useResource(() => loadSuppliers(), 'suppliers')
  const canManage = me.data?.permissions.includes('stock.manage') ?? false

  if (stock.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  const items = stock.data ?? []
  const below = items.filter((item) => item.below_min && item.tracking && item.archived_at === null)
  const shown = onlyBelow ? below : items
  const movable = items.filter((item) => item.tracking && item.archived_at === null)
  const tabButton = (key: Tab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === key}
      onClick={() => setTab(key)}
      className={`inline-flex min-h-11 items-center border-2 border-b-0 px-4 [font:var(--text-price)] ${tab === key ? '-mb-0.5 border-ink bg-paper-deep text-ink' : 'border-transparent text-ink-muted'}`}
    >
      {label}
    </button>
  )

  return (
    <StaffShell current={STOCK_ROUTE} me={me} compact={compact} needs={NEEDS}>
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            <p
              className={CAPTION}
            >{`${String(items.length)} artículos · ${String(below.length)} bajo mínimo`}</p>
            <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
              Stock
            </h1>
          </div>
          <div className="flex flex-wrap gap-3">
            {tab !== 'count' && (
              <button type="button" onClick={() => setTab('count')} className={SECONDARY}>
                Hacer recuento
              </button>
            )}
            {canManage && tab === 'inventory' && (
              <button type="button" onClick={() => setEditing('new')} className={PRIMARY}>
                Nuevo artículo
              </button>
            )}
          </div>
          {canManage && tab === 'suppliers' && (
            <button type="button" onClick={() => setAddingSupplier(true)} className={PRIMARY}>
              Nuevo proveedor
            </button>
          )}
        </div>
        <div role="tablist" aria-label="Secciones de stock" className="flex border-b-2 border-ink">
          {tabButton('inventory', 'Inventario')}
          {tabButton('movements', 'Movimientos')}
          {tabButton('count', 'Recuento')}
          {tabButton('shopping', 'Lista de compra')}
          {tabButton('suppliers', 'Proveedores')}
        </div>
        {saved && (
          <p role="status" className="font-bold">
            {saved}
          </p>
        )}
        {moving && (tab === 'inventory' || tab === 'movements') && (
          <MovementForm
            items={movable}
            first={moving}
            onCancel={() => setMoving(null)}
            onDone={(message) => {
              setMoving(null)
              setSaved(message)
              setMovementsVersion((version) => version + 1)
              stock.reload()
            }}
          />
        )}
        {tab === 'movements' && (
          <MovementsTab
            items={items}
            version={movementsVersion}
            onNew={movable[0] ? () => setMoving(movable[0] as StockItem) : null}
          />
        )}
        {tab === 'count' && (
          <CountTab
            onClosed={() => {
              setMovementsVersion((version) => version + 1)
              stock.reload()
            }}
          />
        )}
        {tab === 'inventory' && (
          <>
            {editing && (
              <ItemForm
                item={editing === 'new' ? null : editing}
                suppliers={suppliers.data ?? []}
                onCancel={() => setEditing(null)}
                onDone={() => {
                  setEditing(null)
                  stock.reload()
                }}
              />
            )}
            <label className={`${LABEL} max-w-xs`}>
              Nivel
              <select
                value={onlyBelow ? 'below' : 'all'}
                onChange={(change) => setOnlyBelow(change.target.value === 'below')}
                className={INPUT}
              >
                <option value="all">Todos</option>
                <option value="below">Bajo mínimo</option>
              </select>
            </label>
            <Block id="inventario" title="Inventario" busy={stock.loading}>
              {stock.data ? (
                shown.length === 0 ? (
                  <p className="font-bold">Todavía no hay artículos.</p>
                ) : (
                  <InventoryTable
                    items={shown}
                    onMove={setMoving}
                    onEdit={canManage ? setEditing : null}
                  />
                )
              ) : stock.error ? (
                <BlockFailure error={stock.error} forbidden={FORBIDDEN} onRetry={stock.reload} />
              ) : (
                <Skeleton lines={4} />
              )}
            </Block>
          </>
        )}
        {tab === 'shopping' && <ShoppingTab canShare={canManage} />}
        {tab === 'suppliers' && (
          <>
            {addingSupplier && (
              <SupplierForm
                onCancel={() => setAddingSupplier(false)}
                onDone={() => {
                  setAddingSupplier(false)
                  suppliers.reload()
                }}
              />
            )}
            <Block id="proveedores" title="Proveedores" busy={suppliers.loading}>
              {suppliers.data ? (
                suppliers.data.length === 0 ? (
                  <p className="font-bold">Todavía no hay proveedores.</p>
                ) : (
                  <SupplierTable items={suppliers.data} />
                )
              ) : suppliers.error ? (
                <BlockFailure
                  error={suppliers.error}
                  forbidden={FORBIDDEN}
                  onRetry={suppliers.reload}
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
