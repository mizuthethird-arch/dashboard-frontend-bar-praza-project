import { useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, PURCHASES_INVOICES_ROUTE } from '../../auth/routes'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { euro } from '../format'
import { PRIMARY, useSave } from '../hours/parts'
import { NoticeToast } from '../NoticeToast'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { Tag } from '../Tag'
import { useResource } from '../use-resource'
import { invoiceState } from './invoice-fields'
import { InvoiceReview } from './InvoiceReview'
import { FORBIDDEN } from './order-text'
import { PurchasesTabs } from './PurchasesTabs'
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

/** An invoice without a file name is told apart by the day it was uploaded. */
const fileName = ({ file_name: name, created_at: at }: SupplierInvoice) =>
  name ?? `Factura del ${dateText(at)}`

function Inbox({
  invoices,
  disabled,
  onOpen,
}: {
  invoices: SupplierInvoice[]
  disabled: boolean
  onOpen: (invoice: SupplierInvoice) => void
}) {
  if (invoices.length === 0) return <p>Todavía no hay facturas.</p>
  return (
    <DataTable headings={['Documento', 'Proveedor', 'Total', 'Lectura', 'Acciones']}>
      {invoices.map((invoice) => {
        const state = invoiceState(invoice)
        return (
          <tr key={invoice.id}>
            <td className={`${CELL} font-bold break-all`}>{fileName(invoice)}</td>
            <td className={CELL}>{invoice.supplier_name ?? '—'}</td>
            <td className={`${CELL} whitespace-nowrap tabular-nums`}>
              {invoice.total_cents === null ? '—' : euro(invoice.total_cents)}
            </td>
            <td className={CELL}>
              <Tag tone={state.tone}>{state.words}</Tag>
            </td>
            <td className={`${CELL} text-right`}>
              <button
                type="button"
                aria-label={`Abrir ${fileName(invoice)}`}
                disabled={disabled}
                onClick={() => onOpen(invoice)}
                className="min-h-11 border-2 border-ink bg-paper px-3"
              >
                Abrir
              </button>
            </td>
          </tr>
        )
      })}
    </DataTable>
  )
}

/** "Facturas de proveedor": a photo of an invoice is read, checked beside the photo, and accepted or rejected. */
export function InvoicesPage() {
  const inbox = useResource(loadInvoices)
  const [open, setOpen] = useState<SupplierInvoice | null>(null)
  const [notice, setNotice] = useState('')
  const { saving, status, run, refuse } = useSave()

  const upload = (file: File | undefined) => {
    if (!file) return
    const problem = invoiceFileProblem(file)
    if (problem) return refuse(problem)
    void run(async () => {
      setOpen(await readInvoice(await uploadInvoice(file)))
      inbox.reload()
    })
  }

  const show = ({ id, ocr, status: state }: SupplierInvoice) =>
    void run(async () =>
      setOpen(await (ocr === 'pending' && state === 'draft' ? readInvoice(id) : loadInvoice(id))),
    )

  const close = () => {
    setOpen(null)
    inbox.reload()
  }

  if (inbox.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  return (
    <SectionPage
      route={PURCHASES_INVOICES_ROUTE}
      needs="procurement.manage"
      caption="Compras · lectura automática de albaranes y facturas"
      title="Facturas de proveedor"
      tabs={<PurchasesTabs current={PURCHASES_INVOICES_ROUTE} />}
      action={
        <label
          className={`${PRIMARY} cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink ${saving ? 'opacity-40' : ''}`}
        >
          Subir factura
          <input
            type="file"
            accept={INVOICE_TYPES.join(',')}
            disabled={saving}
            onChange={(change) => {
              upload(change.target.files?.[0])
              change.target.value = ''
            }}
            className="sr-only"
          />
        </label>
      }
    >
      {saving && (
        <p role="status">
          <Tag tone="warn">Leyendo…</Tag>
        </p>
      )}
      {status}
      {open && (
        <InvoiceReview
          key={open.id}
          invoice={open}
          onClose={close}
          onDone={(words) => {
            setNotice(words)
            close()
          }}
        />
      )}
      <Block id="bandeja" title="Bandeja" busy={inbox.loading}>
        {inbox.data ? (
          <Inbox invoices={inbox.data} disabled={saving} onOpen={show} />
        ) : inbox.error ? (
          <BlockFailure error={inbox.error} forbidden={FORBIDDEN} onRetry={inbox.reload} />
        ) : (
          <Skeleton lines={4} />
        )}
      </Block>
      {notice && (
        <NoticeToast title={notice} text="La tienes en la bandeja." onClose={() => setNotice('')} />
      )}
    </SectionPage>
  )
}
