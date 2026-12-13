import { useState } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { refundPayment, type Payment } from './bill-api'
import {
  euros,
  MAX_REASON,
  METHOD_LABELS,
  MIN_REASON,
  parseEuros,
  refundable,
  refundRefusalText,
} from './bill-form'

/**
 * Gives money back from one payment, all of it or part: the amount is never more than what is left to
 * give back, and a short reason is kept for the owner's records. Only the owner reaches it.
 */
export function RefundForm({
  payment,
  onRefunded,
  onBack,
}: {
  payment: Payment
  onRefunded: () => void
  onBack: () => void
}) {
  const left = refundable(payment)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const typed = amount.trim() === '' ? left : parseEuros(amount)
  const amountOk = typed !== null && typed >= 1 && typed <= left
  const text = reason.trim()
  const reasonOk = text.length >= MIN_REASON && text.length <= MAX_REASON

  async function refund() {
    if (typed === null) return
    setBusy(true)
    setFailure('')
    try {
      const outcome = await refundPayment(
        payment.id,
        { amount_cents: typed, reason: text },
        crypto.randomUUID(),
      )
      if (outcome.kind === 'done') return onRefunded()
      setFailure(refundRefusalText(outcome.code))
    } catch {
      setFailure(refundRefusalText('network'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h3 className="[font:var(--text-subheading)]">
        Reembolsar un cobro en {METHOD_LABELS[payment.method].toLowerCase()}
      </h3>
      <p className="[font:var(--text-body)]">
        Cobrado {euros(payment.amount_cents)} · ya reembolsado {euros(payment.refunded_cents)} · se
        puede reembolsar hasta {euros(left)}.
      </p>
      <label className={`${LABEL} max-w-60`}>
        Importe a reembolsar
        <input
          inputMode="decimal"
          value={amount}
          placeholder={euros(left)}
          onChange={(change) => setAmount(change.target.value)}
          className={INPUT}
        />
      </label>
      {!amountOk && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          El importe va de 0,01 € a {euros(left)}.
        </p>
      )}
      <label className={LABEL}>
        Motivo
        <input
          value={reason}
          maxLength={MAX_REASON}
          onChange={(change) => setReason(change.target.value)}
          className={INPUT}
        />
      </label>
      {failure && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {failure}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy || !amountOk || !reasonOk}
          onClick={refund}
          className={PRIMARY}
        >
          Reembolsar {typed !== null && amountOk ? euros(typed) : ''}
        </button>
        <button type="button" disabled={busy} onClick={onBack} className={SECONDARY}>
          Volver
        </button>
      </div>
    </div>
  )
}
