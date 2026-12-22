import { ApiError, errorForStatus } from '../../shared/api/errors'
import { send } from '../../shared/api/http'
import { isRecord } from '../auth/device'

/** Calls the catalog and answers its JSON object. Any failure is an ApiError. */
export async function callCatalog(
  path: string,
  method = 'GET',
  body?: object,
): Promise<Record<string, unknown>> {
  const init = body && {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
  const response = await send(`/api/v1${path}`, init ?? {})
  if (response === null) throw new ApiError('network')
  if (response.status === 422) throw new ApiError('invalid')
  if (!response.ok) throw errorForStatus(response.status)
  const answer: unknown = await response.json().catch(() => null)
  if (!isRecord(answer)) throw new ApiError('contract')
  return answer
}

/** The list if every row passes the check; anything else is a contract error. */
export function listOf<T>(value: unknown, isRow: (row: unknown) => row is T): T[] {
  if (!Array.isArray(value) || !value.every(isRow)) throw new ApiError('contract')
  return value
}
