import { useState } from 'react'
import { Block } from '../blocks'
import { euro } from '../format'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { quantityText } from '../stock/quantity'
import {
  sendOrder,
  type OrderLine,
  type OrderStatus,
  type PurchaseOrder,
  type SendChannel,
} from './purchases-api'
import { ReceiveForm } from './ReceiveForm'

const STATUS: Record<OrderStatus, string> = {
  draft: 'Borrador',
  sent: 'Enviado',
  partially_received: 'Recibido en parte',
  received: 'Recibido',
}

const packPrice = (cents: number | null, line: OrderLine) =>
  cents === null || line.pack_quantity_milli === null
    ? '—'
    : `${euro(cents)} / ${quantityText(line.pack_quantity_milli, line.unit)}`

function LineRow({ line }: { line: OrderLine }) {
  return (
    <tr>
      <td className={`${CELL} font-bold`}>{line.name}</td>
      <td className={`${CELL} tabular-nums`}>{quantityText(line.quantity_milli, line.unit)}</td>
      <td className={`${CELL} tabular-nums`}>
        {quantityText(line.received_milli, line.unit)}
        {line.over_received && <b className="block text-vino">Llegó más de lo pedido</b>}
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

/** One order: what was asked, what arrived, and the next step. */
export function OrderCard({
  order,
  canManage,
  onChange,
}: {
  order: PurchaseOrder
  canManage: boolean
  onChange: (order: PurchaseOrder) => void
}) {
  const { saving, status, run } = useSave()
  const [receiving, setReceiving] = useState(false)
  const canSend = canManage && (order.status === 'draft' || order.status === 'sent')
  const canReceive = order.status === 'sent' || order.status === 'partially_received'

  const send = (channel: SendChannel, done: string) =>
    void run(async () => onChange(await sendOrder(order.id, channel)), done)

  return (
    <Block
      id={`pedido-${order.id}`}
      title={`Pedido n.º ${order.number} · ${order.supplier_name}`}
      action={<span className="font-bold">{STATUS[order.status]}</span>}
    >
      <DataTable headings={['Artículo', 'Pedido', 'Recibido', 'Precio']}>
        {order.lines.map((line) => (
          <LineRow key={line.id} line={line} />
        ))}
      </DataTable>
      {canSend && (
        <>
          <label className={LABEL}>
            Texto del pedido
            <textarea
              readOnly
              rows={4}
              value={order.message_text}
              onFocus={(focus) => focus.target.select()}
              className={`${INPUT} py-2`}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            {order.supplier_email && (
              <button
                type="button"
                disabled={saving}
                onClick={() => send('email', 'Pedido enviado por correo.')}
                className={PRIMARY}
              >
                Enviar por correo
              </button>
            )}
            {order.supplier_phone && (
              <button
                type="button"
                disabled={saving}
                onClick={() => send('whatsapp', 'Pedido enviado por WhatsApp.')}
                className={PRIMARY}
              >
                Enviar por WhatsApp
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => send('manual', 'Pedido marcado como enviado.')}
              className={SECONDARY}
            >
              Ya lo he enviado yo
            </button>
          </div>
        </>
      )}
      {canReceive && !receiving && (
        <button
          type="button"
          onClick={() => setReceiving(true)}
          className={`${SECONDARY} self-start`}
        >
          Recibir mercancía
        </button>
      )}
      {canReceive && receiving && (
        <ReceiveForm
          order={order}
          onCancel={() => setReceiving(false)}
          onReceived={(received) => {
            setReceiving(false)
            onChange(received)
          }}
        />
      )}
      {status}
    </Block>
  )
}
