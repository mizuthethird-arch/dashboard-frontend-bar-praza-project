import { Tag } from '../../Tag'
import { madridTime, orderNumber } from '../console-board'
import type { Conflict, QueuedMove, SyncReport } from './queue'

const NAMES: Record<string, string> = {
  new: 'Nuevo',
  preparing: 'Preparando',
  ready: 'Listo',
  collected: 'Recogido',
  cancelled: 'Cancelado',
}
const BOX =
  'flex flex-col gap-1 border-[length:var(--line-ui)] border-ink p-4 [font:var(--text-body)]'

const changes = (count: number) => (count === 1 ? '1 cambio' : `${count} cambios`)
const conflictsText = (count: number) => (count === 1 ? '1 conflicto' : `${count} conflictos`)

function conflictText({ number, status }: Conflict): string {
  const name = status === null ? undefined : NAMES[status]
  if (!name) return `${orderNumber(number)} ya no se puede cambiar.`
  return `${orderNumber(number)} ya estaba en ${name} en otro dispositivo: se mantiene ${name}.`
}

/** The banner of a console without network. */
export function OfflineBanner({
  since,
  pending,
  seconds,
  onRetry,
}: {
  since: Date
  pending: number
  seconds: number
  onRetry: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 bg-vino px-4 py-3 [font:var(--text-body)] font-bold text-paper"
    >
      <span>
        {`Sin conexión desde las ${madridTime(since)} · la consola sigue funcionando`}
        {pending > 0 && ` y guarda ${changes(pending)}`}
      </span>
      {pending > 0 && (
        <span className="flex flex-wrap items-center gap-3">
          <span aria-live="off">{`Reintento en ${seconds} s`}</span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-12 border-[length:var(--line-ui)] border-paper px-4"
          >
            Reintentar
          </button>
        </span>
      )}
    </div>
  )
}

/** The taps that wait to be sent, in order, and what happened with the last ones. */
export function OfflinePanel({
  online,
  pending,
  report,
  onDismiss,
}: {
  online: boolean
  pending: QueuedMove[]
  report: SyncReport | null
  onDismiss: () => void
}) {
  if (pending.length === 0 && !report) return null
  return (
    <aside
      aria-label="Cambios sin conexión"
      className="flex w-full shrink-0 flex-col gap-4 border-ink p-4 lg:w-[26rem] lg:border-l-[length:var(--line-bold)]"
    >
      {pending.length > 0 && (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="[font:var(--text-heading)]">{`Pendiente de enviar · ${pending.length}`}</h2>
            <p className="[font:var(--text-small)] text-ink-muted">
              Se envían en orden al volver la conexión
            </p>
          </div>
          <ul className="flex flex-col">
            {pending.map((move) => (
              <li
                key={move.id}
                className="flex items-center justify-between gap-3 border-b border-ink py-2"
              >
                <span className="flex flex-col">
                  <b>{`${orderNumber(move.number)} → ${NAMES[move.to]}`}</b>
                  <small className="text-ink-muted">
                    {`${madridTime(move.tapped_at)} · ${move.by}`}
                  </small>
                </span>
                <Tag tone="warn">En cola</Tag>
              </li>
            ))}
          </ul>
        </>
      )}
      {!online && (
        <p className={`${BOX} bg-paper-deep`}>
          Sin conexión no llegan pedidos de la app ni se puede cobrar.
        </p>
      )}
      {report && (
        <div role="status" className={BOX}>
          <b>Sincronizado</b>
          <span>
            {`${report.applied === 1 ? '1 cambio enviado' : `${report.applied} cambios enviados`} · ${conflictsText(report.conflicts.length)}`}
          </span>
          {report.conflicts.map((conflict) => (
            <span key={conflict.id} className="font-bold text-vino">
              {conflictText(conflict)}
            </span>
          ))}
          <button
            type="button"
            onClick={onDismiss}
            className="mt-2 min-h-12 self-start border-[length:var(--line-ui)] border-ink px-4"
          >
            Entendido
          </button>
        </div>
      )}
    </aside>
  )
}
