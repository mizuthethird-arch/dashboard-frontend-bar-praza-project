import { isRecord } from '../../features/auth/device'
import { ApiError } from './errors'

/** The body of an answer once it has the fields the screen needs. */
export function oneOf<T>(body: unknown, check: (row: unknown) => row is T): T {
  if (!check(body)) throw new ApiError('contract')
  return body
}

/** The `items` of an answer once every one of them has the fields the screen needs. */
export function listOf<T>(body: unknown, check: (row: unknown) => row is T): T[] {
  const items = isRecord(body) ? body.items : undefined
  if (!Array.isArray(items) || !items.every(check)) throw new ApiError('contract')
  return items
}
