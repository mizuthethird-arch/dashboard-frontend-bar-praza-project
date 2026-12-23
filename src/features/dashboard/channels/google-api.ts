import { oneOf } from '../../../shared/api/answers'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'

export type GoogleListing = {
  status: 'never' | 'synced' | 'pending' | 'disabled'
  last_synced_at: string | null
  last_error: string | null
}

const isListing = (row: unknown): row is GoogleListing =>
  isRecord(row) && typeof row.status === 'string'

export const loadGoogleListing = async () =>
  oneOf(await callService('/integrations/google-business'), isListing)

export const syncGoogleListing = async () =>
  oneOf(
    await callService('/integrations/google-business/sync', { method: 'POST', body: {} }),
    isListing,
  )
