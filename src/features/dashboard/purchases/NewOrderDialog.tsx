import { useState, type FormEvent } from 'react'
import { createRequestKeys } from '../../../shared/api/service-call'
import { BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { quantityText, toAmount, toMilli, UNIT_LABELS } from '../stock/quantity'
import { loadShoppingList, type ShoppingLine } from '../stock/shopping-api'
import { DialogFoot, DialogHead, TeamDialog } from '../team/TeamDialog'
import { useResource } from '../use-resource'
import { FORBIDDEN } from './order-text'
import { createOrder, type PurchaseOrder } from './purchases-api'

const TITLE = 'Nuevo pedido desde la lista'

/** What is left to buy from a supplier and is not in an open order yet. */
function linesToOrder(list: ShoppingLine[], orders: PurchaseOrder[]): ShoppingLine[] {
  const ordered = new Set(
    orders
      .filter((order) => order.status !== 'received')
      .flatMap((order) => order.lines.map((line) => line.stock_item_id)),
  )
  return list.filter(
    (line) => line.supplier_id !== null && !line.bought && !ordered.has(line.stock_item_id),
  )
}

function NewOrderForm({
  lines,
  onClose,
  onCreated,
}: {
  lines: ShoppingLine[]
  onClose: () => void
  onCreated: (order: PurchaseOrder) => void
}) {
  const suppliers = new Map(lines.map((line) => [line.supplier_id, line.supplier_name]))
  const [supplierId, setSupplierId] = useState(lines[0].supplier_id)
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [keys] = useState(createRequestKeys)
  const { saving, status, run, refuse } = useSave()
  const shown = lines.filter((line) => line.supplier_id === supplierId)
  const amountOf = (line: ShoppingLine) =>
    typed[line.stock_item_id] ?? toAmount(line.quantity_milli, line.unit)

  const save = (event: FormEvent) => {
    event.preventDefault()
    const wanted = []
    for (const line of shown) {
      const quantity = toMilli(amountOf(line) || '0', line.unit)
      if (quantity === null) return refuse(`Revisa la cantidad de ${line.name}.`)
      if (quantity > 0) wanted.push({ stock_item_id: line.stock_item_id, quantity_milli: quantity })
    }
    if (wanted.length === 0) return refuse('Pide al menos un artículo.')
    const order = { supplier_id: String(supplierId), lines: wanted }
    void run(async () => onCreated(await createOrder(order, keys.keyFor(order))))
  }

  return (
    <form aria-label={TITLE} onSubmit={save} className="flex flex-col gap-4">
      <label className={LABEL}>
        Proveedor
        <select
          value={String(supplierId)}
          onChange={(change) => setSupplierId(change.target.value)}
          className={INPUT}
        >
          {[...suppliers].map(([id, name]) => (
            <option key={id} value={String(id)}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <DataTable fits headings={['Artículo', 'Bajo mínimo', 'Pedir']}>
        {shown.map((line) => (
          <tr key={line.stock_item_id}>
            <td className={`${CELL} font-bold`}>{line.name}</td>
            <td className={`${CELL} tabular-nums`}>
              {`${quantityText(line.on_hand_milli, line.unit)} / mín. ${quantityText(line.min_level_milli, line.unit)}`}
            </td>
            <td className={CELL}>
              <span className="flex items-center gap-2">
                <input
                  aria-label={`Pedir de ${line.name} (${UNIT_LABELS[line.unit]})`}
                  inputMode="decimal"
                  value={amountOf(line)}
                  onChange={(change) =>
                    setTyped({ ...typed, [line.stock_item_id]: change.target.value })
                  }
                  className={`${INPUT} max-w-20 tabular-nums`}
                />
                {UNIT_LABELS[line.unit]}
              </span>
            </td>
          </tr>
        ))}
      </DataTable>
      {status}
      <DialogFoot>
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={saving} className={PRIMARY}>
          Crear borrador
        </button>
      </DialogFoot>
    </form>
  )
}

/** Creates the draft of an order with what one supplier has to bring. */
export function NewOrderDialog({
  orders,
  onClose,
  onCreated,
}: {
  orders: PurchaseOrder[]
  onClose: () => void
  onCreated: (order: PurchaseOrder) => void
}) {
  const list = useResource(loadShoppingList)
  const lines = linesToOrder(list.data ?? [], orders)
  return (
    <TeamDialog label={TITLE} wide onClose={onClose}>
      <DialogHead caption="Compras" title={TITLE} onClose={onClose} />
      {list.data ? (
        lines.length === 0 ? (
          <p>No hay nada que pedir: todo está en un pedido, comprado o sin proveedor.</p>
        ) : (
          <NewOrderForm lines={lines} onClose={onClose} onCreated={onCreated} />
        )
      ) : list.error ? (
        <BlockFailure error={list.error} forbidden={FORBIDDEN} onRetry={list.reload} />
      ) : (
        <Skeleton lines={3} />
      )}
    </TeamDialog>
  )
}
