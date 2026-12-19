import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'

export type RequestKind = 'access' | 'erasure'
export type RequestStatus = 'pending' | 'waiting' | 'processing' | 'done' | 'rejected'

export type DataRequest = {
  id: string
  kind: RequestKind
  status: RequestStatus
  customer_name: string | null
  requested_at: string
  due_at: string
  resolved_at: string | null
  note: string | null
}

export type CloseResult = { kind: 'done'; request: DataRequest } | { kind: 'conflict' }

const KINDS = ['access', 'erasure']
const STATUSES = ['pending', 'waiting', 'processing', 'done', 'rejected']

function isDataRequest(row: unknown): row is DataRequest {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    KINDS.includes(String(row.kind)) &&
    STATUSES.includes(String(row.status)) &&
    typeof row.requested_at === 'string' &&
    typeof row.due_at === 'string'
  )
}

async function call(path: string, init: RequestInit): Promise<Response> {
  const response = await attempt(path, init)
  if (!(response instanceof Response)) throw new ApiError('network')
  return response
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => {
    throw new ApiError('contract')
  })
}

/** The GDPR requests of the venue, newest first, all or one status. */
export async function loadDataRequests(status: RequestStatus | ''): Promise<DataRequest[]> {
  const path = status ? `/api/v1/data-requests?status=${status}` : '/api/v1/data-requests'
  const response = await call(path, { cache: 'no-store' })
  if (!response.ok) throw errorForStatus(response.status)
  const body = await readJson(response)
  const requests = isRecord(body) ? body.requests : undefined
  if (!Array.isArray(requests) || !requests.every(isDataRequest)) throw new ApiError('contract')
  return requests
}

/** Closes a request as done or rejected. A 409 or a 404 means it changed meanwhile. */
export async function closeDataRequest(
  id: string,
  status: 'done' | 'rejected',
  note: string,
): Promise<CloseResult> {
  const text = note.trim()
  const response = await call(`/api/v1/data-requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(text ? { status, note: text } : { status }),
  })
  if (response.status === 409 || response.status === 404) return { kind: 'conflict' }
  if (!response.ok) throw errorForStatus(response.status)
  const request = await readJson(response)
  if (!isDataRequest(request)) throw new ApiError('contract')
  return { kind: 'done', request }
}
