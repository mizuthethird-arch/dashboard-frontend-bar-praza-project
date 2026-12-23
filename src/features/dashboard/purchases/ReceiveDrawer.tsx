import { useState, type FormEvent } from 'react'
import { createRequestKeys } from '../../../shared/api/service-call'
import { formatEuros, parseEuros } from '../../catalog/dish-form'
import { CHECK, INPUT, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { quantityText, toAmount, toMilli, UNIT_LABELS } from '../stock/quantity'
import { DialogFoot, DialogHead, TeamDialog } from '../team/TeamDialog'
import { orderCode } from './order-text'
import { receiveOrder, type OrderLine, type PurchaseOrder, type Receipt } from './purchases-api'

type Typed = { amount: string; price: string }

const pendingOf = (line: OrderLine) => Math.max(0, line.quantity_milli - line.received_milli)

const priceOf = (line: OrderLine) => line.received_price_cents ?? line.price_cents

const typedLine = (line: OrderLine): Typed => {
  const cents = priceOf(line)
  return {
    amount: toAmount(pendingOf(line), line.unit),
    price: cents === null ? '' : formatEuros(cents),
  }
}

/** The lines of which less came than was still pending: "0,5 kg de Pulpo". */
function missingText(lines: OrderLine[], typed: Typed[]): string {
  return lines
    .flatMap((line, index) => {
      const came = toMilli(typed[index].amount || '0', line.unit)
      const missing = came === null ? 0 : pendingOf(line) - came
      return missing > 0 ? [`${quantityText(missing, line.unit)} de ${line.name}`] : []
    })
    .join(', ')
}

/** Writes down what came of an order. A line left at 0 has not come yet. */
export function ReceiveDrawer({
  order,
  onReceived,
  onClose,
}: {
  order: PurchaseOrder
  onReceived: (order: PurchaseOrder) => void
  onClose: () => void
}) {
  const [typed, setTyped] = useState<Typed[]>(order.lines.map(typedLine))
  const [close, setClose] = useState(false)
  const [keys] = useState(createRequestKeys)
  const { saving, status, run, refuse } = useSave()
  const title = `Recibir ${orderCode(order)}`
  const missing = missingText(order.lines, typed)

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
        return refuse(`Revisa la cantidad y el coste de ${line.name}.`)
      }
      if (quantity > 0) {
        lines.push({
          line_id: line.id,
          quantity_milli: quantity,
          ...(cents !== undefined && cents !== line.price_cents && { price_cents: cents }),
        })
      }
    }
    if (lines.length === 0) return refuse('Escribe la cantidad de algún artículo que haya llegado.')
    const receipt = { lines, close }
    void run(async () => onReceived(await receiveOrder(order.id, receipt, keys.keyFor(receipt))))
  }

  return (
    <TeamDialog label={title} drawer wide onClose={onClose}>
      <DialogHead caption={`Compras · ${order.supplier_name}`} title={title} onClose={onClose} />
      <form aria-label={title} onSubmit={save} className="flex flex-col gap-5">
        <DataTable fits headings={['Artículo', 'Pedido', 'Recibido', 'Coste']}>
          {order.lines.map((line, index) => (
            <tr key={line.id}>
              <td className={`${CELL} font-bold`}>{line.name}</td>
              <td className={`${CELL} tabular-nums`}>
                {quantityText(line.quantity_milli, line.unit)}
                {line.received_milli > 0 && (
                  <span className="block text-ink-muted">
                    {`Ya llegó ${quantityText(line.received_milli, line.unit)}`}
                  </span>
                )}
              </td>
              <td className={CELL}>
                <input
                  aria-label={`Recibido de ${line.name} (${UNIT_LABELS[line.unit]})`}
                  inputMode="decimal"
                  value={typed[index].amount}
                  onChange={(change) => type(index, { amount: change.target.value })}
                  className={`${INPUT} max-w-[90px] tabular-nums`}
                />
              </td>
              <td className={CELL}>
                {line.pack_quantity_milli === null ? (
                  '—'
                ) : (
                  <span className="flex flex-wrap items-center gap-1">
                    <input
                      aria-label={`Coste de ${line.name} (€)`}
                      inputMode="decimal"
                      value={typed[index].price}
                      onChange={(change) => type(index, { price: change.target.value })}
                      className={`${INPUT} max-w-[90px] tabular-nums`}
                    />
                    {`€ / ${quantityText(line.pack_quantity_milli, line.unit)}`}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
        {missing && (
          <p role="status" className="border-2 border-naranja-text bg-paper-deep p-3 font-bold">
            {`Faltan ${missing}. Se anotará en el pedido.`}
          </p>
        )}
        <p className="[font:var(--text-small)] text-ink-muted">
          Al confirmar se crean entradas de stock y se actualiza el coste de los platos.
        </p>
        <label className={CHECK}>
          <input
            type="checkbox"
            checked={close}
            onChange={(change) => setClose(change.target.checked)}
          />
          Cerrar el pedido aunque falte algo
        </label>
        {status}
        <DialogFoot>
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Confirmar recepción
          </button>
        </DialogFoot>
      </form>
    </TeamDialog>
  )
}
