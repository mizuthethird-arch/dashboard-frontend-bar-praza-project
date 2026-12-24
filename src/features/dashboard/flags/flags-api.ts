import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import { hasList } from '../api/ask'

export type Flag = { key: string; enabled: boolean }

const isFlag = (row: unknown): row is Flag =>
  isRecord(row) && typeof row.key === 'string' && typeof row.enabled === 'boolean'

export async function loadFlags(): Promise<Flag[]> {
  const body = await callService('/feature-flags')
  if (!hasList('items', isFlag)(body)) throw new ApiError('contract')
  return body.items as Flag[]
}

export async function setFlag(key: string, enabled: boolean): Promise<Flag> {
  const path = `/feature-flags/${encodeURIComponent(key)}`
  const flag = await callService(path, { method: 'PATCH', body: { enabled } })
  if (!isFlag(flag)) throw new ApiError('contract')
  return flag
}
