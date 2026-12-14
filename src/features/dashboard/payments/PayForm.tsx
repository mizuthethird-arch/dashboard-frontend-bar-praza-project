import { useState } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { payBill, type PaymentRequest } from './bill-api'
import { euros, parseEuros, refusalText } from './bill-form'
import { Tabs } from './Tabs'

type Method = 'cash' | 'card_terminal'

const METHODS: { value: Method; label: string }[] = [
  { value: 'cash', label: 'Efectivo' },
  { value: 'card_terminal', label: 'Tarjeta' },
]

/**
 * Charges an amount with cash or the card terminal. Cash may say what the customer handed over, to show
 * the change. The amount is fixed: the whole bill or exactly one split part.
 */
export function PayForm({
  orderId,
  title,
  amountCents,
  partId,
  onPaid,
  onStale,
  onBack,
}: {
  orderId: string
  title: string
  amountCents: number
  partId?: string
  onPaid: () => void
  onStale: (text: string) => void
  onBack: () => void
}) {
  const [method, setMethod] = useState<Method>('cash')
  const [handed, setHanded] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const tendered = handed.trim() === '' ? amountCents : parseEuros(handed)
  const valid = tendered !== null && tendered >= amountCents
  const change = valid && method === 'cash' ? tendered - amountCents : 0

  async function pay() {
    const request: PaymentRequest = {
      method,
      amount_cents: amountCents,
      ...(method === 'cash' && handed.trim() !== '' && tendered !== null
        ? { tendered_cents: tendered }
        : {}),
      ...(partId ? { split_part_id: partId } : {}),
    }
    setBusy(true)
    setFailure('')
    try {
      const outcome = await payBill(orderId, request, crypto.randomUUID())
      if (outcome.kind === 'done') return onPaid()
      if (outcome.code === 'part_paid') return onStale(refusalText(outcome.code))
      setFailure(refusalText(outcome.code))
    } catch {
      setFailure(refusalText('network'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h3 className="[font:var(--text-subheading)]">{title}</h3>
      <Tabs label="Forma de pago" value={method} options={METHODS} onChange={setMethod} />
      {method === 'cash' && (
        <label className={LABEL}>
          Entregado (opcional)
          <input
            inputMode="decimal"
            value={handed}
            placeholder={euros(amountCents)}
            onChange={(change) => setHanded(change.target.value)}
            className={INPUT}
          />
        </label>
      )}
      {method === 'cash' && valid && change > 0 && (
        <p role="status" className="[font:var(--text-subheading)]">
          Cambio: {euros(change)}
        </p>
      )}
      {method === 'cash' && !valid && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          Lo entregado no puede ser menos que {euros(amountCents)}.
        </p>
      )}
      {failure && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {failure}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy || !valid} onClick={pay} className={PRIMARY}>
          Cobrar {euros(amountCents)}
        </button>
        <button type="button" disabled={busy} onClick={onBack} className={SECONDARY}>
          Volver
        </button>
      </div>
    </div>
  )
}
