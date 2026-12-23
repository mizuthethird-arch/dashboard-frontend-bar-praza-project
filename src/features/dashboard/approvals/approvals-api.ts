import { ApiError } from '../../../shared/api/errors'
import { errorDetail } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import { ask, bodyOf, explain, hasList } from '../api/ask'
import { texts } from '../hours/hours-api'
import type { CompRequest } from '../payments/bill-api'
import { timeOf } from '../timeclock/format'

export type Person = { id: string; name: string }
export type Approval = {
  id: string
  action: 'cancel' | 'comp'
  order_id: string
  order_number: string
  detail: string
  requested_by_name: string
  created_at: string
  expires_at: string
}
export type Requested = { approval: Approval; approvers: Person[] }
export type ApprovalInput =
  | { action: 'cancel'; order_id: string; reason: string }
  | { action: 'comp'; order_id: string; comp: CompRequest }

const APPROVALS = '/api/v1/approvals'
const REFUSALS = {
  already_requested: 'Esta acción ya espera una aprobación.',
  not_found: 'Este pedido ya no existe.',
  service_unavailable: 'No pudimos comprobarlo ahora. Inténtalo de nuevo en un momento.',
  already_decided: 'Otra persona ya respondió a esta petición.',
  pin_not_set: 'Esta persona todavía no tiene PIN.',
  not_allowed_to_approve: 'Esta persona no puede aprobarlo.',
  action_refused: 'El pedido ha cambiado y ya no lo permite.',
  approval_expired: 'La petición ha caducado. Pídela otra vez.',
}

const isApproval = (row: unknown): row is Approval =>
  isRecord(row) &&
  texts(
    row,
    'id',
    'order_id',
    'order_number',
    'detail',
    'requested_by_name',
    'created_at',
    'expires_at',
  ) &&
  (row.action === 'cancel' || row.action === 'comp')

const isPerson = (row: unknown): row is Person => isRecord(row) && texts(row, 'id', 'name')

const isRequested = (body: unknown): body is Requested =>
  isRecord(body) &&
  isApproval(body.approval) &&
  Array.isArray(body.approvers) &&
  body.approvers.every(isPerson)

/** The requests that wait for an answer, oldest first. */
export const loadApprovals = async () =>
  bodyOf(await ask(APPROVALS), hasList('items', isApproval)).items as Approval[]

/** Asks for an approval, and says who can give it. */
export async function requestApproval(input: ApprovalInput): Promise<Requested> {
  const answer = await ask(APPROVALS, 'POST', input)
  explain(answer, REFUSALS)
  return bodyOf(answer, isRequested)
}

async function decide(id: string, decision: object): Promise<void> {
  const answer = await ask(`${APPROVALS}/${encodeURIComponent(id)}/decide`, 'POST', decision)
  explain(answer, REFUSALS)
  if (answer.code === 'wrong_pin') {
    const left = errorDetail(answer.body, 'attempts_left')
    throw new Error(
      `PIN incorrecto. ${left === 1 ? 'Queda 1 intento' : `Quedan ${String(left)} intentos`}.`,
    )
  }
  if (answer.code === 'locked') {
    const until = errorDetail(answer.body, 'locked_until')
    throw new Error(
      typeof until === 'string'
        ? `PIN bloqueado hasta las ${timeOf(until)}.`
        : 'PIN bloqueado. Inténtalo más tarde.',
    )
  }
  if (!answer.ok) bodyOf(answer, isApproval)
}

/** Approves a request with the PIN of the approver, which runs the action. */
export const approve = (id: string, approverId: string, pin: string) =>
  decide(id, { decision: 'approve', approver_id: approverId, pin })

export const reject = (id: string) => decide(id, { decision: 'reject' })

/** Whether a failure means the request is over, so its dialog has nothing left to ask. */
export const isOver = (error: unknown) =>
  !(error instanceof ApiError) &&
  [REFUSALS.already_decided, REFUSALS.action_refused, REFUSALS.approval_expired].includes(
    (error as Error).message,
  )
