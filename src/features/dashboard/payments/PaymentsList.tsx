import { SECONDARY } from '../hours/parts'
import type { OrderPayments, Payment } from './bill-api'
import { euros, METHOD_LABELS, refundable } from './bill-form'

/** The payments taken on an order with what was given back of each, and the way to refund one. */
export function PaymentsList({
  payments,
  onRefund,
}: {
  payments: OrderPayments
  onRefund: (payment: Payment) => void
}) {
  return (
    <section aria-label="Cobros de la cuenta" className="flex flex-col gap-3">
      <h3 className="[font:var(--text-subheading)]">Cobros</h3>
      <ul className="flex flex-col gap-2">
        {payments.items.map((payment) => (
          <li
            key={payment.id}
            className="flex flex-wrap items-center gap-3 [font:var(--text-body)]"
          >
            <span className="grow">
              {METHOD_LABELS[payment.method]} · {euros(payment.amount_cents)}
              {payment.refunded_cents > 0 && ` · reembolsado ${euros(payment.refunded_cents)}`}
            </span>
            {refundable(payment) > 0 ? (
              <button type="button" onClick={() => onRefund(payment)} className={SECONDARY}>
                Reembolsar {METHOD_LABELS[payment.method].toLowerCase()}{' '}
                {euros(payment.amount_cents)}
              </button>
            ) : (
              <span className="border-[length:var(--line-ui)] border-olive px-3 py-1 [font:var(--text-caption)] uppercase">
                Reembolsado
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
