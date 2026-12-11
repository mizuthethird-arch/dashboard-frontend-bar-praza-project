import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import type { Period } from './business-date'

export type ExportKind = 'orders' | 'products' | 'peak_hours'

/** Asks reports for the CSV of one report and returns its signed download link. */
export async function requestExport(kind: ExportKind, period: Period): Promise<{ url: string }> {
  const response = await attempt('/api/v1/exports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, from: period.from, to: period.to }),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status !== 201) throw errorForStatus(response.status)
  const body: unknown = await response.json()
  if (!isRecord(body) || typeof body.url !== 'string') throw new ApiError('contract')
  return { url: body.url }
}
