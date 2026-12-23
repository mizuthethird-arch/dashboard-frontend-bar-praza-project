import { useState } from 'react'
import { euro } from '../format'
import { Card, INPUT, LABEL, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { InvoiceForm } from './InvoiceForm'
import { FORBIDDEN } from './OrdersTab'
import {
  INVOICE_TYPES,
  invoiceFileProblem,
  loadInvoice,
  loadInvoices,
  readInvoice,
  uploadInvoice,
  type SupplierInvoice,
} from './purchases-api'

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })

function Invoices({ items, onSaved }: { items: SupplierInvoice[]; onSaved: () => void }) {
  const [open, setOpen] = useState<SupplierInvoice | null>(null)
  const { saving, status, run, refuse } = useSave()

  const upload = (file: File | undefined) => {
    if (!file) return
    const problem = invoiceFileProblem(file)
    if (problem) return refuse(problem)
    void run(async () => setOpen(await readInvoice(await uploadInvoice(file))))
  }

  const show = ({ id, ocr }: SupplierInvoice) =>
    void run(async () => setOpen(await (ocr === 'pending' ? readInvoice(id) : loadInvoice(id))))

  if (open) {
    return (
      <InvoiceForm
        key={open.id}
        invoice={open}
        onClose={() => {
          setOpen(null)
          onSaved()
        }}
      />
    )
  }

  return (
    <>
      <label className={`${LABEL} max-w-xl`}>
        Foto o PDF de una factura
        <input
          type="file"
          accept={INVOICE_TYPES.join(',')}
          disabled={saving}
          onChange={(change) => upload(change.target.files?.[0])}
          className={`${INPUT} py-2`}
        />
      </label>
      {saving && <p role="status">Leyendo la factura…</p>}
      {status}
      {items.length === 0 ? (
        <p>Todavía no hay facturas.</p>
      ) : (
        <DataTable headings={['Proveedor', 'Número', 'Subida', 'Total', 'Estado', 'Acciones']}>
          {items.map((invoice) => (
            <tr key={invoice.id}>
              <td className={`${CELL} font-bold`}>{invoice.supplier_name ?? 'Sin leer'}</td>
              <td className={CELL}>{invoice.invoice_number ?? '—'}</td>
              <td className={CELL}>{dateText(invoice.created_at)}</td>
              <td className={`${CELL} tabular-nums`}>
                {invoice.total_cents === null ? '—' : euro(invoice.total_cents)}
              </td>
              <td className={CELL}>
                {invoice.status === 'confirmed' ? 'Confirmada' : 'Por confirmar'}
              </td>
              <td className={CELL}>
                <button
                  type="button"
                  aria-label={`Abrir factura ${invoice.invoice_number ?? 'sin leer'}`}
                  disabled={saving}
                  onClick={() => show(invoice)}
                  className={SECONDARY}
                >
                  Abrir
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </>
  )
}

/** "Facturas": a photo of a supplier invoice becomes a draft that the owner checks and confirms. */
export function InvoicesTab() {
  return (
    <Card id="facturas" title="Facturas de proveedores" load={loadInvoices} forbidden={FORBIDDEN}>
      {(items, resource) => <Invoices items={items} onSaved={resource.reload} />}
    </Card>
  )
}
