import type { TagTone } from '../Tag'
import type { InvoiceField, SupplierInvoice } from './purchases-api'

/** Under this the reading is not to be trusted without a look. */
const LOW_CONFIDENCE = 80

export const FIELD_LABELS: Record<InvoiceField, string> = {
  supplier_name: 'Proveedor',
  invoice_number: 'Nº factura',
  issue_date: 'Fecha',
  total_cents: 'Total',
}

export const isLow = (confidence: number | null) =>
  confidence !== null && confidence < LOW_CONFIDENCE

/** The names of what the reading is not sure of, in the order of the review. */
export function doubtfulFields({ confidence, lines }: SupplierInvoice): string[] {
  const fields = Object.keys(FIELD_LABELS) as InvoiceField[]
  return [
    ...fields.filter((field) => isLow(confidence[field])).map((field) => FIELD_LABELS[field]),
    ...lines.flatMap((line, index) => (isLow(line.confidence) ? [`Línea ${index + 1}`] : [])),
  ]
}

export const fieldCount = (count: number) => `${count} ${count === 1 ? 'campo' : 'campos'}`

export function invoiceState(invoice: SupplierInvoice): { tone: TagTone; words: string } {
  if (invoice.status === 'confirmed') return { tone: 'ok', words: 'Aceptada' }
  if (invoice.status === 'rejected') return { tone: 'off', words: 'Rechazada' }
  if (invoice.ocr === 'pending') return { tone: 'off', words: 'Sin leer' }
  if (invoice.ocr === 'failed') {
    return { tone: 'late', words: 'Ilegible · vuelve a sacar la foto' }
  }
  const doubts = doubtfulFields(invoice).length
  return { tone: 'warn', words: doubts ? `Revisar · ${fieldCount(doubts)}` : 'Revisar' }
}
