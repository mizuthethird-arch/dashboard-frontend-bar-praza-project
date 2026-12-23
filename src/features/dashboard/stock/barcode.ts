import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'

/** An EAN-8, UPC-A or EAN-13 whose last digit checks the others. */
export function isBarcode(text: string): boolean {
  if (!/^(\d{8}|\d{12,13})$/.test(text)) return false
  const sum = [...text]
    .reverse()
    .reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0)
  return sum % 10 === 0
}

/** The id of the stock item with this barcode, or null when none has it. */
export async function findByBarcode(barcode: string): Promise<string | null> {
  const response = await attempt('/api/v1/stock/lookup-barcode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ barcode }),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 404) return null
  if (!response.ok) throw errorForStatus(response.status)
  const item: unknown = await response.json()
  if (!isRecord(item) || typeof item.id !== 'string') throw new ApiError('contract')
  return item.id
}
