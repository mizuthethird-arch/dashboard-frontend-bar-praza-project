import { useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE } from '../../auth/routes'
import { whenText } from '../bar/audit-format'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, SECONDARY } from '../hours/parts'
import { useResource } from '../use-resource'
import { CloseRequestDialog } from './CloseRequestDialog'
import {
  closeDataRequest,
  loadDataRequests,
  type DataRequest,
  type RequestStatus,
} from './data-requests-api'

const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const FORBIDDEN = 'No tienes permiso para ver las solicitudes de datos.'
const STATUS_LABELS: Record<RequestStatus, string> = {
  pending: 'Pendiente',
  waiting: 'Esperando pedidos',
  processing: 'En curso',
  done: 'Atendida',
  rejected: 'Rechazada',
}
const OPEN: RequestStatus[] = ['pending', 'waiting', 'processing']

type Closing = { request: DataRequest; status: 'done' | 'rejected' }

const nameOf = (request: DataRequest) => request.customer_name ?? 'Sin nombre'
const isOpen = (request: DataRequest) => OPEN.includes(request.status)
const isOverdue = (request: DataRequest) =>
  isOpen(request) && Date.parse(request.due_at) < Date.now()

function RequestRow({
  request,
  onClose,
}: {
  request: DataRequest
  onClose: (closing: Closing) => void
}) {
  const name = nameOf(request)
  const open = isOpen(request)
  const canAttend = open && request.kind === 'access'
  return (
    <tr>
      <td className={CELL}>{request.kind === 'access' ? 'Acceso' : 'Supresión'}</td>
      <td className={`${CELL} font-bold`}>{name}</td>
      <td className={CELL}>{STATUS_LABELS[request.status]}</td>
      <td className={`${CELL} whitespace-nowrap`}>{whenText(request.requested_at)}</td>
      <td className={`${CELL} whitespace-nowrap`}>
        {whenText(request.due_at)}
        {isOverdue(request) && <strong className="ml-2 text-vino">Vencida</strong>}
      </td>
      <td className={`${CELL} flex flex-wrap gap-2`}>
        {canAttend && (
          <button
            type="button"
            aria-label={`Atender solicitud de ${name}`}
            onClick={() => onClose({ request, status: 'done' })}
            className={SECONDARY}
          >
            Atender
          </button>
        )}
        {open && (
          <button
            type="button"
            aria-label={`Rechazar solicitud de ${name}`}
            onClick={() => onClose({ request, status: 'rejected' })}
            className={SECONDARY}
          >
            Rechazar
          </button>
        )}
      </td>
    </tr>
  )
}

/** "Solicitudes de datos": the access and erasure requests of customers with their one-month deadline. */
export function DataRequestsTab() {
  const [status, setStatus] = useState<RequestStatus | ''>('')
  const [closing, setClosing] = useState<Closing | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const list = useResource(() => loadDataRequests(status), status)

  if (list.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  const save = async (target: Closing, note: string) => {
    setBusy(true)
    setFailed(false)
    try {
      const result = await closeDataRequest(target.request.id, target.status, note)
      setNotice(
        result.kind === 'conflict'
          ? 'La solicitud ya estaba cerrada. Se ha actualizado la lista.'
          : '',
      )
      setClosing(null)
      list.reload()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const dialogTitle = closing?.status === 'done' ? 'Atender la solicitud' : 'Rechazar la solicitud'

  return (
    <>
      <label className={`${LABEL} max-w-xs`}>
        Estado
        <select
          value={status}
          onChange={(change) => setStatus(change.target.value as RequestStatus | '')}
          className={INPUT}
        >
          <option value="">Todas</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {notice && <p role="status">{notice}</p>}
      <Block id="solicitudes" title="Solicitudes de datos" busy={list.loading}>
        {list.data ? (
          list.data.length === 0 ? (
            <p className="font-bold">No hay solicitudes con este estado.</p>
          ) : (
            <div className="overflow-x-auto border-2 border-ink">
              <table
                aria-label="Solicitudes de datos"
                className="w-full min-w-[44rem] border-collapse [font:var(--text-small)]"
              >
                <thead>
                  <tr>
                    {['Tipo', 'Cliente', 'Estado', 'Solicitada', 'Vence'].map((heading) => (
                      <th key={heading} scope="col" className={HEAD}>
                        {heading}
                      </th>
                    ))}
                    <th className={HEAD}>
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.map((request) => (
                    <RequestRow key={request.id} request={request} onClose={setClosing} />
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : list.error ? (
          <BlockFailure error={list.error} forbidden={FORBIDDEN} onRetry={list.reload} />
        ) : (
          <Skeleton lines={4} />
        )}
      </Block>
      {closing && (
        <CloseRequestDialog
          title={dialogTitle}
          busy={busy}
          failed={failed}
          onConfirm={(note) => save(closing, note)}
          onClose={() => setClosing(null)}
        />
      )}
    </>
  )
}
