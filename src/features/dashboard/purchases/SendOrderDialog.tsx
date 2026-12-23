import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DialogFoot, DialogHead, TeamDialog } from '../team/TeamDialog'
import { orderCode } from './order-text'
import { sendOrder, type PurchaseOrder, type SendChannel } from './purchases-api'

/** Sends an order to its supplier and shows the message they get. */
export function SendOrderDialog({
  order,
  onClose,
  onSent,
}: {
  order: PurchaseOrder
  onClose: () => void
  onSent: (order: PurchaseOrder) => void
}) {
  const channels: { value: SendChannel; label: string }[] = [
    ...(order.supplier_phone ? [{ value: 'whatsapp' as const, label: 'WhatsApp' }] : []),
    ...(order.supplier_email ? [{ value: 'email' as const, label: 'Email' }] : []),
    { value: 'manual', label: 'Ya lo he enviado yo' },
  ]
  const [channel, setChannel] = useState(channels[0].value)
  const [day, setDay] = useState(order.delivery_date ?? '')
  const { saving, status, run } = useSave()
  const title = `Enviar ${orderCode(order)} a ${order.supplier_name}`

  const send = (event: FormEvent) => {
    event.preventDefault()
    void run(async () =>
      onSent(await sendOrder(order.id, { channel, ...(day && { delivery_date: day }) })),
    )
  }

  return (
    <TeamDialog label={title} wide onClose={onClose}>
      <DialogHead caption="Compras" title={title} onClose={onClose} />
      <form aria-label={title} onSubmit={send} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={LABEL}>
            Canal
            <select
              value={channel}
              onChange={(change) => setChannel(change.target.value as SendChannel)}
              className={INPUT}
            >
              {channels.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL}>
            Entrega prevista
            <input
              type="date"
              value={day}
              onChange={(change) => setDay(change.target.value)}
              className={INPUT}
            />
          </label>
        </div>
        <p
          role="region"
          aria-label="Mensaje al proveedor"
          className="max-w-xs border-2 border-ink bg-paper-deep p-3 [font:var(--text-small)] break-words whitespace-pre-line select-text"
        >
          {order.message_text}
        </p>
        {status}
        <DialogFoot>
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Enviar pedido
          </button>
        </DialogFoot>
      </form>
    </TeamDialog>
  )
}
