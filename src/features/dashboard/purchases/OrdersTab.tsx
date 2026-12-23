import { useState } from 'react'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { PRIMARY, useSave } from '../hours/parts'
import { CAPTION } from '../stock/parts'
import { loadShoppingList, type ShoppingLine } from '../stock/shopping-api'
import { useResource } from '../use-resource'
import { createRequestKeys } from '../../../shared/api/service-call'
import { OrderCard } from './OrderCard'
import { createOrder, loadOrders, type NewOrder, type PurchaseOrder } from './purchases-api'

export const FORBIDDEN = 'No tienes permiso para ver las compras.'

type Suggestion = { supplierName: string; order: NewOrder }

/** One order for each supplier with what is left to buy and is not in an open order yet. */
function suggestionsFor(list: ShoppingLine[], orders: PurchaseOrder[]): Suggestion[] {
  const ordered = new Set(
    orders
      .filter((order) => order.status !== 'received')
      .flatMap((order) => order.lines.map((line) => line.stock_item_id)),
  )
  const bySupplier = new Map<string, Suggestion>()
  for (const line of list) {
    if (line.supplier_id === null || line.bought || ordered.has(line.stock_item_id)) continue
    const suggestion = bySupplier.get(line.supplier_id) ?? {
      supplierName: String(line.supplier_name),
      order: { supplier_id: line.supplier_id, lines: [] },
    }
    suggestion.order.lines.push({
      stock_item_id: line.stock_item_id,
      quantity_milli: line.quantity_milli,
    })
    bySupplier.set(line.supplier_id, suggestion)
  }
  return [...bySupplier.values()]
}

function NewOrders({
  orders,
  onCreated,
}: {
  orders: PurchaseOrder[]
  onCreated: (order: PurchaseOrder) => void
}) {
  const list = useResource(loadShoppingList)
  const { saving, status, run } = useSave()
  const [keys] = useState(createRequestKeys)
  const suggestions = suggestionsFor(list.data ?? [], orders)

  const create = (order: NewOrder) =>
    void run(async () => {
      const created = await createOrder(order, keys.keyFor(order))
      keys.done()
      onCreated(created)
    }, 'Pedido creado. Revísalo y envíalo.')

  return (
    <Block id="nuevo-pedido" title="Desde la lista de compra" busy={list.loading}>
      {list.data ? (
        suggestions.length === 0 ? (
          <p>No hay nada que pedir: todo está en un pedido, comprado o sin proveedor.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {suggestions.map(({ supplierName, order }) => (
              <li key={order.supplier_id} className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => create(order)}
                  className={PRIMARY}
                >
                  {`Crear pedido a ${supplierName}`}
                </button>
                <span className={CAPTION}>
                  {`${order.lines.length} ${order.lines.length === 1 ? 'artículo' : 'artículos'}`}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : list.error ? (
        <BlockFailure error={list.error} forbidden={FORBIDDEN} onRetry={list.reload} />
      ) : (
        <Skeleton lines={2} />
      )}
      {status}
    </Block>
  )
}

/** "Pedidos": the orders to the suppliers, from the shopping list to the received goods. */
export function OrdersTab({ canManage }: { canManage: boolean }) {
  const orders = useResource(loadOrders)
  const all = orders.data ?? []
  const change = (changed: PurchaseOrder) =>
    orders.update(all.map((order) => (order.id === changed.id ? changed : order)))

  return (
    <>
      {canManage && orders.data && (
        <NewOrders orders={all} onCreated={(created) => orders.update([created, ...all])} />
      )}
      {orders.data ? (
        all.length === 0 ? (
          <p className="font-bold">Todavía no hay pedidos.</p>
        ) : (
          all.map((order) => (
            <OrderCard key={order.id} order={order} canManage={canManage} onChange={change} />
          ))
        )
      ) : orders.error ? (
        <BlockFailure error={orders.error} forbidden={FORBIDDEN} onRetry={orders.reload} />
      ) : (
        <Skeleton lines={4} />
      )}
    </>
  )
}
