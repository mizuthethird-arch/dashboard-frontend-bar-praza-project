import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE } from '../../auth/routes'
import { BlockFailure } from '../blocks'
import { useExitMotion } from '../exit-motion'
import { keepFocusInside } from '../focus-trap'
import { PRIMARY, SECONDARY } from '../hours/parts'
import { useResource } from '../use-resource'
import {
  cancelSplit,
  loadBill,
  loadPayments,
  type Bill,
  type OrderPayments,
  type Payment,
} from './bill-api'
import { euros, partLabel, refusalText } from './bill-form'
import { CompForm } from './CompForm'
import { GiftCardForm } from './GiftCardForm'
import { PayForm } from './PayForm'
import { PaymentsList } from './PaymentsList'
import { RefundForm } from './RefundForm'
import { SplitForm } from './SplitForm'

type View =
  | { name: 'bill' }
  | { name: 'split' }
  | { name: 'comp' }
  | { name: 'gift' }
  | { name: 'refund'; payment: Payment }
  | { name: 'pay'; title: string; amount: number; partId?: string }

const FORBIDDEN = 'No tienes permiso para cobrar.'
const ROW =
  'flex items-baseline justify-between gap-4 border-b-[length:var(--line-hair)] border-ink py-2 [font:var(--text-body)]'

/**
 * The bill of one order: total, paid, comped and what is left, with the ways to settle it: charge it all,
 * split it into parts and charge each part, or give an invitación or a discount (payments.comp, or orders.take
 * with the approval of someone who has it).
 * The owner (payments.refund) also sees the payments taken and can give money back from one.
 */
export function BillDialog({
  orderId,
  number,
  canComp,
  canAsk,
  canRefund,
  onClose,
  onChanged,
}: {
  orderId: string
  number: string
  canComp: boolean
  canAsk: boolean
  canRefund: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const bill = useResource(() => loadBill(orderId), orderId)
  const payments = useResource(
    () => (canRefund ? loadPayments(orderId) : Promise.resolve(null)),
    `${orderId}:${String(canRefund)}`,
  )
  const [view, setView] = useState<View>({ name: 'bill' })
  const [notice, setNotice] = useState('')
  const { leaving, exit } = useExitMotion(onClose)

  const changed = () => {
    setView({ name: 'bill' })
    setNotice('')
    bill.reload()
    payments.reload()
    onChanged()
  }

  const stale = (text: string) => {
    changed()
    setNotice(text)
  }

  async function cancel() {
    const outcome = await cancelSplit(orderId).catch(() => null)
    if (outcome?.kind === 'done') return changed()
    setNotice(refusalText(outcome?.kind === 'refused' ? outcome.code : 'network'))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') exit()
    else keepFocusInside(event)
  }

  if (bill.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  return (
    <div
      data-motion="backdrop"
      data-leaving={leaving || undefined}
      className="fixed inset-0 z-[var(--z-dialog)] flex items-end justify-center bg-band/60 p-4 sm:items-center"
    >
      <div
        ref={panel}
        data-motion="modal"
        data-leaving={leaving || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="flex max-h-full w-full max-w-3xl flex-col gap-4 overflow-y-auto border-[length:var(--line-hair)] border-ink bg-paper p-6 text-ink shadow-block"
      >
        <header className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="[font:var(--text-heading)]">
            Cobrar {number}
          </h2>
          <button type="button" aria-label="Cerrar" onClick={exit} className={SECONDARY}>
            Cerrar
          </button>
        </header>

        {bill.error ? (
          <BlockFailure error={bill.error} forbidden={FORBIDDEN} onRetry={bill.reload} />
        ) : !bill.data ? (
          <p>Cargando…</p>
        ) : view.name === 'split' ? (
          <SplitForm
            bill={bill.data}
            onCreated={changed}
            onBack={() => setView({ name: 'bill' })}
          />
        ) : view.name === 'comp' ? (
          <CompForm
            bill={bill.data}
            canComp={canComp}
            onGiven={changed}
            onBack={() => setView({ name: 'bill' })}
          />
        ) : view.name === 'gift' ? (
          <GiftCardForm
            orderId={orderId}
            onPaid={changed}
            onBack={() => setView({ name: 'bill' })}
          />
        ) : view.name === 'refund' ? (
          <RefundForm
            payment={view.payment}
            onRefunded={changed}
            onBack={() => setView({ name: 'bill' })}
          />
        ) : view.name === 'pay' ? (
          <PayForm
            orderId={orderId}
            title={view.title}
            amountCents={view.amount}
            {...(view.partId ? { partId: view.partId } : {})}
            onPaid={changed}
            onStale={stale}
            onBack={() => setView({ name: 'bill' })}
          />
        ) : (
          <Summary
            bill={bill.data}
            payments={payments.data ?? null}
            showsComp={canComp || canAsk}
            notice={notice}
            onView={setView}
            onCancelSplit={cancel}
          />
        )}
      </div>
    </div>
  )
}

function Summary({
  bill,
  payments,
  showsComp,
  notice,
  onView,
  onCancelSplit,
}: {
  bill: Bill
  payments: OrderPayments | null
  showsComp: boolean
  notice: string
  onView: (view: View) => void
  onCancelSplit: () => void
}) {
  const split = bill.split
  const anyPaid = split?.parts.some((part) => part.payment_id !== null) ?? false
  return (
    <div className="flex flex-col gap-4">
      <dl>
        <div className={ROW}>
          <dt>Total</dt>
          <dd className="tabular-nums">{euros(bill.total_cents)}</dd>
        </div>
        <div className={ROW}>
          <dt>Cobrado</dt>
          <dd className="tabular-nums">{euros(bill.paid_cents)}</dd>
        </div>
        {bill.comped_cents > 0 && (
          <div className={ROW}>
            <dt>Invitado</dt>
            <dd className="tabular-nums">{euros(bill.comped_cents)}</dd>
          </div>
        )}
        {payments !== null && payments.refunded_cents > 0 && (
          <div className={ROW}>
            <dt>Reembolsado</dt>
            <dd className="tabular-nums">{euros(payments.refunded_cents)}</dd>
          </div>
        )}
        <div className={ROW}>
          <dt className="[font:var(--text-subheading)]">Por cobrar</dt>
          <dd className="[font:var(--text-display-m)] tabular-nums">{euros(bill.due_cents)}</dd>
        </div>
      </dl>

      {notice && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {notice}
        </p>
      )}

      {bill.due_cents === 0 && <p className="[font:var(--text-subheading)]">Cuenta cobrada.</p>}

      {payments !== null && payments.items.length > 0 && (
        <PaymentsList
          payments={payments}
          onRefund={(payment) => onView({ name: 'refund', payment })}
        />
      )}

      {split && (
        <section aria-label="División de la cuenta" className="flex flex-col gap-3">
          <h3 className="[font:var(--text-subheading)]">Partes de la cuenta</h3>
          <ul className="flex flex-col gap-2">
            {split.parts.map((part) => (
              <li
                key={part.id}
                className="flex flex-wrap items-center gap-3 [font:var(--text-body)]"
              >
                <span className="grow">
                  {partLabel(part)} · {euros(part.amount_cents)}
                </span>
                {part.payment_id ? (
                  <span className="border-[length:var(--line-ui)] border-olive px-3 py-1 [font:var(--text-caption)] uppercase">
                    Pagada
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onView({
                        name: 'pay',
                        title: `Cobrar ${partLabel(part).toLowerCase()}`,
                        amount: part.amount_cents,
                        partId: part.id,
                      })
                    }
                    className={PRIMARY}
                  >
                    Cobrar {partLabel(part).toLowerCase()}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!anyPaid && (
            <button type="button" onClick={onCancelSplit} className={`${SECONDARY} self-start`}>
              Cancelar división
            </button>
          )}
        </section>
      )}

      {!split && bill.due_cents > 0 && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              onView({ name: 'pay', title: 'Cobrar la cuenta', amount: bill.due_cents })
            }
            className={PRIMARY}
          >
            Cobrar {euros(bill.due_cents)}
          </button>
          <button type="button" onClick={() => onView({ name: 'split' })} className={SECONDARY}>
            Dividir la cuenta
          </button>
          <button type="button" onClick={() => onView({ name: 'gift' })} className={SECONDARY}>
            Tarjeta regalo
          </button>
          {showsComp && (
            <button type="button" onClick={() => onView({ name: 'comp' })} className={SECONDARY}>
              Invitación o descuento
            </button>
          )}
        </div>
      )}
    </div>
  )
}
