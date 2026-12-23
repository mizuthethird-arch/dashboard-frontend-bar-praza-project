import { useContext, useState } from 'react'
import { DashboardServices } from '../api/services'
import { Block, BlockFailure } from '../blocks'
import { useSave } from '../hours/parts'
import { CELL, Table } from '../Table'
import { timeOf } from '../timeclock/format'
import { useLiveResource } from '../use-live-resource'
import { ApprovalDialog } from './ApprovalDialog'
import { loadApprovals, reject, type Approval, type Person } from './approvals-api'

const BUTTON = 'min-h-11 border-2 border-ink px-3 whitespace-nowrap'
const ACTIONS = { cancel: 'Cancelación', comp: 'Invitación' }

/** The cancels and invitations that wait for someone who may approve them. Hidden while there are none. */
export function PendingApprovals() {
  const { api } = useContext(DashboardServices)
  const pending = useLiveResource(async () => {
    const [items, me] = await Promise.all([loadApprovals(), api.me()])
    return { items, me: { id: me.staffId, name: me.displayName } satisfies Person }
  })
  const [open, setOpen] = useState<Approval | null>(null)
  const { saving, status, run } = useSave()

  if (pending.error && pending.error.kind !== 'unauthorized') {
    return (
      <Block id="approvals" title="Aprobaciones pendientes">
        <BlockFailure
          error={pending.error}
          forbidden="No tienes permiso para ver las aprobaciones."
          onRetry={pending.reload}
        />
      </Block>
    )
  }
  const items = pending.data?.items ?? []
  if (!pending.data || items.length === 0) return status

  const refuse = (approval: Approval) =>
    run(async () => {
      await reject(approval.id)
      pending.reload()
    })
  const close = () => {
    setOpen(null)
    pending.reload()
  }

  return (
    <Block
      id="approvals"
      title="Aprobaciones pendientes"
      action={<span>{items.length === 1 ? '1 pendiente' : `${items.length} pendientes`}</span>}
    >
      {status}
      <Table label="Aprobaciones pendientes" headings={['Hora', 'Pide', 'Acción', 'Detalle', '']}>
        {items.map((approval) => (
          <tr key={approval.id}>
            <td className={`${CELL} tabular-nums`}>{timeOf(approval.created_at)}</td>
            <td className={`${CELL} font-bold`}>{approval.requested_by_name}</td>
            <td className={CELL}>{ACTIONS[approval.action]}</td>
            <td className={CELL}>{`Pedido ${approval.order_number} · ${approval.detail}`}</td>
            <td className={`${CELL} text-right`}>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  disabled={saving}
                  aria-label={`Rechazar la petición de ${approval.requested_by_name}`}
                  onClick={() => void refuse(approval)}
                  className={BUTTON}
                >
                  Rechazar
                </button>
                <button type="button" onClick={() => setOpen(approval)} className={BUTTON}>
                  Aprobar con PIN
                </button>
              </div>
            </td>
          </tr>
        ))}
      </Table>
      {open && (
        <ApprovalDialog
          approval={open}
          approvers={[pending.data.me]}
          onApproved={close}
          onClosed={close}
        />
      )}
    </Block>
  )
}
