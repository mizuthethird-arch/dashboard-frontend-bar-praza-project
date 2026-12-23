import { euro } from '../format'
import { SECONDARY } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { quantityText } from '../stock/quantity'
import { Tag } from '../Tag'
import { DialogFoot, DialogHead, TeamDialog } from '../team/TeamDialog'
import { orderCode, orderState } from './order-text'
import type { OrderLine, PurchaseOrder } from './purchases-api'

const packPrice = (cents: number | null, line: OrderLine) =>
  cents === null || line.pack_quantity_milli === null
    ? '—'
    : `${euro(cents)} / ${quantityText(line.pack_quantity_milli, line.unit)}`

function LineRow({ line, isClosed }: { line: OrderLine; isClosed: boolean }) {
  return (
    <tr>
      <td className={`${CELL} font-bold`}>{line.name}</td>
      <td className={`${CELL} tabular-nums`}>{quantityText(line.quantity_milli, line.unit)}</td>
      <td className={`${CELL} tabular-nums`}>
        {quantityText(line.received_milli, line.unit)}
        {line.over_received && <b className="block text-vino">Llegó más de lo pedido</b>}
        {isClosed && line.received_milli < line.quantity_milli && (
          <b className="block text-vino">Llegó menos de lo pedido</b>
        )}
      </td>
      <td className={`${CELL} tabular-nums`}>
        {packPrice(line.price_cents, line)}
        {line.price_changed && (
          <b className="block text-vino">
            {`Precio distinto: ${packPrice(line.received_price_cents, line)}`}
          </b>
        )}
      </td>
    </tr>
  )
}

/** One order in full: what was asked, what came and at what price. */
export function OrderDialog({
  order,
  onClose,
  onSendAgain,
}: {
  order: PurchaseOrder
  onClose: () => void
  onSendAgain: (() => void) | null
}) {
  const state = orderState(order)
  const title = `${orderCode(order)} · ${order.supplier_name}`
  return (
    <TeamDialog label={title} wide onClose={onClose}>
      <DialogHead caption="Compras" title={title} onClose={onClose} />
      <div>
        <Tag tone={state.tone}>{state.words}</Tag>
      </div>
      <DataTable fits headings={['Artículo', 'Pedido', 'Recibido', 'Precio']}>
        {order.lines.map((line) => (
          <LineRow key={line.id} line={line} isClosed={order.status === 'received'} />
        ))}
      </DataTable>
      <DialogFoot>
        {onSendAgain && (
          <button type="button" onClick={onSendAgain} className={SECONDARY}>
            Enviar otra vez
          </button>
        )}
        <button type="button" onClick={onClose} className={SECONDARY}>
          Volver a la lista
        </button>
      </DialogFoot>
    </TeamDialog>
  )
}
