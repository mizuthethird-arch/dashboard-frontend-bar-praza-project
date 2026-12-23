import { useState, type FormEvent } from 'react'
import { createRequestKeys } from '../../../shared/api/service-call'
import { parseEuros } from '../../catalog/dish-form'
import { CHECK, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { FORM } from '../stock/parts'
import { quantityText, toAmount, toMilli, UNIT_LABELS } from '../stock/quantity'
import { receiveOrder, type OrderLine, type PurchaseOrder, type Receipt } from './purchases-api'

type Typed = { amount: string; price: string }

const pendingAmount = (line: OrderLine) =>
  toAmount(Math.max(0, line.quantity_milli - line.received_milli), line.unit)

/** Writes down what arrived of an order. A line left at 0 has not arrived yet. */
export function ReceiveForm({
  order,
  onReceived,
  onCancel,
}: {
  order: PurchaseOrder
  onReceived: (order: PurchaseOrder) => void
  onCancel: () => void
}) {
  const [typed, setTyped] = useState<Typed[]>(
    order.lines.map((line) => ({ amount: pendingAmount(line), price: '' })),
  )
  const [close, setClose] = useState(false)
  const [keys] = useState(createRequestKeys)
  const { saving, status, run, refuse } = useSave()

  const type = (index: number, change: Partial<Typed>) =>
    setTyped(typed.map((row, i) => (i === index ? { ...row, ...change } : row)))

  const save = (event: FormEvent) => {
    event.preventDefault()
    const lines: Receipt['lines'] = []
    for (const [index, line] of order.lines.entries()) {
      const { amount, price } = typed[index]
      const quantity = toMilli(amount || '0', line.unit)
      const cents = price.trim() ? parseEuros(price) : undefined
      if (quantity === null || cents === null) {
        return refuse(`Revisa la cantidad y el precio de ${line.name}.`)
      }
      if (quantity > 0) {
        lines.push({
          line_id: line.id,
          quantity_milli: quantity,
          ...(cents !== undefined && { price_cents: cents }),
        })
      }
    }
    if (lines.length === 0) return refuse('Escribe la cantidad de algún artículo que haya llegado.')
    const receipt = { lines, close }
    void run(async () => onReceived(await receiveOrder(order.id, receipt, keys.keyFor(receipt))))
  }

  return (
    <form aria-label={`Recibir pedido n.º ${order.number}`} onSubmit={save} className={FORM}>
      {order.lines.map((line, index) => (
        <div key={line.id} className="grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>
            {`Ha llegado de ${line.name} (${UNIT_LABELS[line.unit]})`}
            <input
              inputMode="decimal"
              value={typed[index].amount}
              onChange={(change) => type(index, { amount: change.target.value })}
              className={INPUT}
            />
          </label>
          {line.pack_quantity_milli !== null && (
            <label className={LABEL}>
              {`Precio nuevo de ${line.name} (€ por ${quantityText(line.pack_quantity_milli, line.unit)}), si cambió`}
              <input
                inputMode="decimal"
                value={typed[index].price}
                onChange={(change) => type(index, { price: change.target.value })}
                className={INPUT}
              />
            </label>
          )}
        </div>
      ))}
      <label className={CHECK}>
        <input
          type="checkbox"
          checked={close}
          onChange={(change) => setClose(change.target.checked)}
        />
        Cerrar el pedido aunque falte algo
      </label>
      {status}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving} className={PRIMARY}>
          Guardar lo recibido
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
