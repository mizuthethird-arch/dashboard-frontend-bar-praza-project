import { ApiError } from '../../../shared/api/errors'
import { isRecord } from '../../auth/device'
import { call, texts } from '../hours/hours-api'

export type TableQr = { table_id: string; table_label: string; token: string; url: string }

/** Creates the QR of a table; the one before stops working. The answer is the only place the token appears. */
export async function createTableQr(tableId: string): Promise<TableQr> {
  const body = await call(`/tables/${encodeURIComponent(tableId)}/qr`, 'POST')
  if (!isRecord(body) || !texts(body, 'table_id', 'table_label', 'token', 'url')) {
    throw new ApiError('contract')
  }
  return body as TableQr
}
