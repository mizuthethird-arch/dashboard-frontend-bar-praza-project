import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { TeamDialog } from '../team/TeamDialog'
import { approve, isOver, reject, type Requested } from './approvals-api'

const PIN_FORMAT = /^\d{4,8}$/
const ACTIONS = { cancel: 'cancelación', comp: 'invitación' }

/** Someone with the permission approves a request with their PIN, or rejects it. The PIN is emptied after every try. */
export function ApprovalDialog({
  approval,
  approvers,
  onApproved,
  onClosed,
}: Requested & {
  onApproved: () => void
  onClosed: () => void
}) {
  const [approverId, setApproverId] = useState(approvers[0]?.id ?? '')
  const [pin, setPin] = useState('')
  const [over, setOver] = useState(false)
  const { saving, status, run, refuse } = useSave()
  const title = `Aprobar ${ACTIONS[approval.action]} de ${approval.requested_by_name}`

  const decide = (action: () => Promise<void>, done: () => void) =>
    run(async () => {
      try {
        await action()
        done()
      } catch (error) {
        setOver(isOver(error))
        throw error
      } finally {
        setPin('')
      }
    })
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (!PIN_FORMAT.test(pin)) return refuse('El PIN tiene de 4 a 8 cifras.')
    void decide(() => approve(approval.id, approverId, pin), onApproved)
  }

  return (
    <TeamDialog label={title} onClose={onClosed}>
      <h2 className="[font:var(--text-heading)]">{title}</h2>
      <p>{`Pedido ${approval.order_number} · ${approval.detail}`}</p>
      {over || approvers.length === 0 ? (
        <>
          {approvers.length === 0 && <p>Ahora mismo nadie del equipo puede aprobarlo.</p>}
          {status}
          <button type="button" onClick={onClosed} className={`${SECONDARY} self-end`}>
            Cerrar
          </button>
        </>
      ) : (
        <form onSubmit={send} noValidate className="flex flex-col gap-4">
          <label className={LABEL}>
            Quién aprueba
            <select
              value={approverId}
              onChange={(event) => setApproverId(event.target.value)}
              className={INPUT}
            >
              {approvers.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL}>
            PIN de quien aprueba
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pin}
              maxLength={8}
              onChange={(event) => setPin(event.target.value)}
              className={INPUT}
            />
          </label>
          <p className="[font:var(--text-small)] text-ink-muted">
            Queda en auditoría con el nombre de quien aprueba. La petición caduca a los 10 minutos.
          </p>
          {status}
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void decide(() => reject(approval.id), onClosed)}
              className={SECONDARY}
            >
              Rechazar
            </button>
            <button type="submit" disabled={saving} className={PRIMARY}>
              Aprobar
            </button>
          </div>
        </form>
      )}
    </TeamDialog>
  )
}
