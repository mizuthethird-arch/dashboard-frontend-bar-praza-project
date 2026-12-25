import { useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE } from '../../auth/routes'
import { whenText } from '../bar/audit-format'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { SECONDARY } from '../hours/parts'
import { useResource } from '../use-resource'
import { CloseRequestDialog } from './CloseRequestDialog'
import {
  closeDataRequest,
  loadDataRequests,
  type DataRequest,
  type RequestStatus,
} from './data-requests-api'
import { phoneCards } from '../phone-cards'

const HEADINGS = ['Cliente', 'Tipo', 'Recibida', 'Vence', 'Estado'] as const

const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const TAG =
  'rounded-pill border-[length:var(--line-ui)] border-ink px-3 whitespace-nowrap [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const FORBIDDEN = 'No tienes permiso para ver las solicitudes de datos.'
const DAY = 86_400_000
const WARNING_DAYS = 15
const STATUS_LABELS: Record<RequestStatus, string> = {
  pending: 'Recibida',
  waiting: 'Esperando pedidos',
  processing: 'En curso',
  done: 'Completada',
  rejected: 'Rechazada',
}
const STEPS = ['Recibida', 'Identidad comprobada', 'En curso', 'Completada (máx. un mes)']
const OPEN: RequestStatus[] = ['pending', 'waiting', 'processing']

type Filter = 'open' | 'closed' | 'all'
type Closing = { request: DataRequest; status: 'done' | 'rejected' }

const nameOf = (request: DataRequest) => request.customer_name ?? 'Sin nombre'
const isOpen = (request: DataRequest) => OPEN.includes(request.status)
const daysLate = (request: DataRequest) =>
  isOpen(request) ? Math.floor((Date.now() - Date.parse(request.due_at)) / DAY) : 0
const isClose = (request: DataRequest) =>
  isOpen(request) && Date.parse(request.due_at) - Date.now() < WARNING_DAYS * DAY

function warningText(count: number): string {
  return count === 1
    ? '1 solicitud vence en menos de 15 días.'
    : `${count} solicitudes vencen en menos de 15 días.`
}

function RequestRow({
  request,
  onClose,
}: {
  request: DataRequest
  onClose: (closing: Closing) => void
}) {
  const name = nameOf(request)
  const open = isOpen(request)
  const late = daysLate(request)
  return (
    <tr>
      <td className={`${CELL} font-bold`}>{name}</td>
      <td className={CELL}>
        <span className={TAG}>{request.kind === 'access' ? 'Acceso' : 'Borrado'}</span>
      </td>
      <td className={`${CELL} whitespace-nowrap`}>{whenText(request.requested_at)}</td>
      <td className={`${CELL} whitespace-nowrap ${late > 0 ? 'font-bold text-vino' : ''}`}>
        {whenText(request.due_at)}
        {late > 0 && ` · ${late} días de retraso`}
      </td>
      <td className={CELL}>
        <span className={TAG}>{STATUS_LABELS[request.status]}</span>
      </td>
      <td className={`${CELL} flex flex-wrap justify-end gap-2`}>
        {open && request.kind === 'access' && (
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

function FilterGroup({
  value,
  openCount,
  onChange,
}: {
  value: Filter
  openCount: number
  onChange: (value: Filter) => void
}) {
  const options: { value: Filter; label: string }[] = [
    { value: 'open', label: `Pendientes (${openCount})` },
    { value: 'closed', label: 'Completadas' },
    { value: 'all', label: 'Todas' },
  ]
  return (
    <div role="group" aria-label="Estado" className="flex w-fit border-2 border-ink">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-10 px-4 font-semibold ${
            option.value === value ? 'bg-ink text-paper' : 'bg-paper text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** "Solicitudes de datos": the access and erasure requests of customers with their one-month deadline. */
export function DataRequestsTab() {
  const [filter, setFilter] = useState<Filter>('open')
  const [closing, setClosing] = useState<Closing | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const list = useResource(() => loadDataRequests())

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
  const all = list.data ?? []
  const shown = all.filter((request) => filter === 'all' || isOpen(request) === (filter === 'open'))
  const warned = all.filter(isClose).length
  const dialogTitle = closing?.status === 'done' ? 'Atender la solicitud' : 'Rechazar la solicitud'

  return (
    <>
      <FilterGroup value={filter} openCount={all.filter(isOpen).length} onChange={setFilter} />
      {warned > 0 && (
        <p role="status" className="border-2 border-ink bg-paper-deep p-3 font-bold">
          {warningText(warned)}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <Block id="solicitudes" title="Solicitudes de datos" busy={list.loading}>
        {list.data ? (
          shown.length === 0 ? (
            <p className="font-bold">No hay solicitudes con este estado.</p>
          ) : (
            <div className="overflow-x-auto border-2 border-ink">
              <table
                {...phoneCards(HEADINGS)}
                aria-label="Solicitudes de datos"
                className="w-full min-w-[44rem] border-collapse [font:var(--text-small)]"
              >
                <thead>
                  <tr>
                    {HEADINGS.map((heading) => (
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
                  {shown.map((request) => (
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
      <section aria-labelledby="pasos" className="flex max-w-xl flex-col gap-2">
        <h2
          id="pasos"
          className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase"
        >
          Pasos de cada solicitud
        </h2>
        <ol aria-labelledby="pasos" className="flex list-decimal flex-col gap-1 pl-5">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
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
