import { useState } from 'react'
import { Navigate } from 'react-router'
import { ApiError } from '../../../shared/api/errors'
import { ModifierNames } from '../../../shared/ModifierNames'
import { LOGIN_ROUTE } from '../../auth/routes'
import type { OrderStatus } from '../api/contracts'
import { ApprovalDialog } from '../approvals/ApprovalDialog'
import { requestApproval, type Requested } from '../approvals/approvals-api'
import { whenText } from '../bar/audit-format'
import { BlockFailure, Skeleton } from '../blocks'
import { euro, hourMinute } from '../format'
import { SECONDARY } from '../hours/parts'
import { Badge } from '../OrdersToday'
import { useResource } from '../use-resource'
import { CancelDialog } from './CancelDialog'
import { cancelOrder, loadOrder, loadTimeline, type TimelineEntry } from './orders-api'

const CAPTION = '[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const FORBIDDEN = 'No tienes permiso para ver este pedido.'
const CANCELLABLE: readonly string[] = ['new', 'preparing', 'ready']

const STATUS_WORDS: Record<OrderStatus, string> = {
  new: 'Nuevo',
  preparing: 'Preparando',
  ready: 'Listo',
  collected: 'Recogido',
  open: 'Abierto',
  paid: 'Pagado',
  cancelled: 'Cancelado',
}

const ACTORS: Record<string, string> = { customer: 'Cliente', system: 'Sistema', staff: 'Personal' }

const statusWord = (status: string | null) =>
  status === null ? '—' : (STATUS_WORDS[status as OrderStatus] ?? status)

/** Who made a change: the person and the device when staff did it, else who it was. */
function actorText(entry: TimelineEntry): string {
  const names = [entry.staff_name, entry.device_name].filter((name) => name !== null)
  return names.length > 0 ? names.join(' · ') : (ACTORS[entry.actor_kind] ?? entry.actor_kind)
}

function Timeline({ id, version }: { id: string; version: number }) {
  const timeline = useResource(() => loadTimeline(id), `${id}:${version}`)
  if (timeline.error) {
    return <BlockFailure error={timeline.error} forbidden={FORBIDDEN} onRetry={timeline.reload} />
  }
  if (!timeline.data) return <Skeleton lines={2} />
  if (timeline.data.length === 0) return <p>Todavía sin cambios.</p>
  return (
    <ol className="flex flex-col gap-1">
      {timeline.data.map((entry, index) => (
        <li key={index} className="flex flex-wrap justify-between gap-3 border-b border-ink py-1">
          <span className="font-bold">{statusWord(entry.to_status)}</span>
          <span>{actorText(entry)}</span>
          <span className="whitespace-nowrap tabular-nums">{whenText(entry.at)}</span>
        </li>
      ))}
    </ol>
  )
}

/**
 * One order opened from the list: its lines with notes, the total, the status history and, for
 * whoever may, the cancel with a reason. A cancel that loses a race shows the order as it is now.
 */
export function OrderDetail({
  id,
  canCancel,
  canAsk,
  onClose,
  onChanged,
}: {
  id: string
  canCancel: boolean
  /** Whether someone else may approve the cancel with their PIN. */
  canAsk: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const detail = useResource(() => loadOrder(id), id)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [requested, setRequested] = useState<Requested | null>(null)
  const [changed, setChanged] = useState(false)
  const [version, setVersion] = useState(0)

  if (detail.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />
  const order = detail.data
  const title = order ? `Pedido ${order.number}` : 'Pedido'

  const confirm = async (reason: string) => {
    setBusy(true)
    setFailure('')
    try {
      if (!canCancel) {
        setRequested(await requestApproval({ action: 'cancel', order_id: id, reason }))
        setAsking(false)
        return
      }
      const result = await cancelOrder(id, reason)
      if (result.kind === 'done') detail.update(result.order)
      else {
        setChanged(true)
        detail.reload()
      }
      setAsking(false)
      setVersion((current) => current + 1)
      onChanged()
    } catch (error) {
      setFailure(
        error instanceof ApiError || canCancel
          ? 'No se pudo cancelar el pedido. Inténtalo de nuevo.'
          : (error as Error).message,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-4 border-2 border-ink bg-paper-deep p-5 shadow-block"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="[font:var(--text-display-m)] uppercase">{title}</h2>
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cerrar
        </button>
      </div>
      {detail.error ? (
        <BlockFailure error={detail.error} forbidden={FORBIDDEN} onRetry={detail.reload} />
      ) : detail.loading && !order ? (
        <Skeleton lines={4} />
      ) : !order ? (
        <p>Este pedido ya no existe.</p>
      ) : (
        <>
          {changed && (
            <p role="status" className="font-bold text-vino">
              El pedido cambió mientras tanto. Ahora está: {statusWord(order.status)}.
            </p>
          )}
          <dl className="grid gap-4 sm:grid-cols-4">
            <div>
              <dt className={CAPTION}>Estado</dt>
              <dd>
                <Badge status={order.status} />
              </dd>
            </div>
            <div>
              <dt className={CAPTION}>A nombre de</dt>
              <dd>{order.customer_name ?? 'Sin nombre'}</dd>
            </div>
            <div>
              <dt className={CAPTION}>Recogida</dt>
              <dd className="tabular-nums">
                {order.pickup_at ? hourMinute(order.pickup_at) : 'Sin hora'}
              </dd>
            </div>
            <div>
              <dt className={CAPTION}>Total</dt>
              <dd className="font-bold tabular-nums">{euro(order.total_cents)}</dd>
            </div>
          </dl>
          <ul className="flex flex-col gap-1">
            {order.items.map((line, index) => (
              <li key={`${line.variant_id}-${index}`} className="border-b border-ink py-1">
                <div className="flex justify-between gap-3">
                  <span>
                    <span className="tabular-nums">{line.qty}× </span>
                    {line.name}
                  </span>
                  <span className="tabular-nums">{euro(line.line_cents)}</span>
                </div>
                <ModifierNames modifiers={line.modifiers} />
                {line.note && <p className="[font:var(--text-small)]">Nota: {line.note}</p>}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2">
            <h3 className={CAPTION}>Historial</h3>
            <Timeline id={id} version={version} />
          </div>
          {(canCancel || canAsk) && CANCELLABLE.includes(order.status) && (
            <div>
              <button
                type="button"
                onClick={() => {
                  setFailure('')
                  setAsking(true)
                }}
                className={SECONDARY}
              >
                {canCancel ? 'Cancelar pedido' : 'Pedir cancelación'}
              </button>
            </div>
          )}
          {(canCancel || canAsk) && order.status === 'open' && (
            <p className="[font:var(--text-small)]">
              Un ticket del personal no se cancela entero. En Tomar pedido puedes quitar las líneas
              que aún no están en cocina.
            </p>
          )}
          {asking && (
            <CancelDialog
              number={order.number}
              busy={busy}
              failure={failure}
              onConfirm={(reason) => void confirm(reason)}
              onClose={() => setAsking(false)}
            />
          )}
          {requested && (
            <ApprovalDialog
              {...requested}
              onApproved={() => {
                setRequested(null)
                detail.reload()
                setVersion((current) => current + 1)
                onChanged()
              }}
              onClosed={() => setRequested(null)}
            />
          )}
        </>
      )}
    </section>
  )
}
