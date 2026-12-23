import { useState, type FormEvent } from 'react'
import { formatEuros, parseEuros } from '../../catalog/dish-form'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { Block } from '../blocks'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { toAmount, toMilli, UNIT_LABELS } from '../stock/quantity'
import { loadStock, type StockItem } from '../stock/stock-api'
import { Tag } from '../Tag'
import { useResource } from '../use-resource'
import { Warning } from '../Warning'
import { doubtfulFields, FIELD_LABELS, fieldCount, isLow } from './invoice-fields'
import { linesText, orderCode } from './order-text'
import {
  confirmInvoice,
  loadOrders,
  rejectInvoice,
  type ConfirmedInvoice,
  type InvoiceField,
  type InvoiceLine,
  type SupplierInvoice,
} from './purchases-api'

type TypedLine = {
  description: string
  itemId: string
  quantity: string
  price: string
  /** What one unit of the line holds, in kg, l or pieces. Null until it is typed. */
  pack: string | null
  savedPack: number | null
}

const EMPTY: TypedLine = {
  description: '',
  itemId: '',
  quantity: '1',
  price: '',
  pack: null,
  savedPack: null,
}

const typedLine = (line: InvoiceLine): TypedLine => ({
  description: line.description,
  itemId: line.stock_item_id ?? '',
  quantity: toAmount(line.quantity_milli, 'unit'),
  price: formatEuros(line.unit_price_cents),
  pack: null,
  savedPack: line.pack_quantity_milli,
})

const packText = (line: TypedLine, item: StockItem) =>
  line.pack ?? (line.savedPack === null ? '1' : toAmount(line.savedPack, item.unit))

function readLine(line: TypedLine, item: StockItem | undefined) {
  const quantity = toMilli(line.quantity, 'unit')
  const cents = parseEuros(line.price)
  const pack = item ? toMilli(packText(line, item), item.unit) : undefined
  if (!line.description.trim() || !quantity || cents === null || pack === null || pack === 0) {
    return null
  }
  return {
    description: line.description.trim(),
    stock_item_id: item ? item.id : null,
    quantity_milli: quantity,
    unit_price_cents: cents,
    ...(pack !== undefined && { pack_quantity_milli: pack }),
  }
}

/** How sure the reading is: a bar and its number, in red when it needs a look. */
function Confidence({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-2 whitespace-nowrap tabular-nums">
      <span
        aria-hidden="true"
        className="hidden h-2 w-15 border border-ink bg-paper sm:inline-block"
      >
        <span
          className={`block h-full ${isLow(value) ? 'bg-vino' : 'bg-olive'}`}
          style={{ width: `${String(value)}%` }}
        />
      </span>
      {`${value} %`}
    </span>
  )
}

function LineFields({
  line,
  number,
  items,
  confidence,
  onChange,
  onRemove,
}: {
  line: TypedLine
  number: number
  items: StockItem[]
  confidence: number | null
  onChange: (change: Partial<TypedLine>) => void
  onRemove: () => void
}) {
  const item = items.find((candidate) => candidate.id === line.itemId)
  return (
    <fieldset className="grid gap-3 border-2 border-ink p-3 sm:grid-cols-2 xl:grid-cols-3">
      <legend className="px-1 font-bold">{`Línea ${number}`}</legend>
      {confidence !== null && (
        <div className="flex items-center gap-2 sm:col-span-2 xl:col-span-3">
          <Confidence value={confidence} />
        </div>
      )}
      <label className={LABEL}>
        Concepto
        <input
          maxLength={200}
          value={line.description}
          onChange={(change) => onChange({ description: change.target.value })}
          className={INPUT}
        />
      </label>
      <label className={LABEL}>
        Cantidad
        <input
          inputMode="decimal"
          value={line.quantity}
          onChange={(change) => onChange({ quantity: change.target.value })}
          className={INPUT}
        />
      </label>
      <label className={LABEL}>
        Precio por unidad (€)
        <input
          inputMode="decimal"
          value={line.price}
          onChange={(change) => onChange({ price: change.target.value })}
          className={INPUT}
        />
      </label>
      <label className={LABEL}>
        Artículo del stock
        <select
          value={line.itemId}
          onChange={(change) => onChange({ itemId: change.target.value, pack: null })}
          className={INPUT}
        >
          <option value="">No es del stock</option>
          {items.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {item && (
        <label className={LABEL}>
          {`Contenido por unidad (${UNIT_LABELS[item.unit]})`}
          <input
            inputMode="decimal"
            value={packText(line, item)}
            onChange={(change) => onChange({ pack: change.target.value })}
            className={INPUT}
          />
        </label>
      )}
      <button type="button" onClick={onRemove} className={`${SECONDARY} self-end`}>
        {`Quitar línea ${number}`}
      </button>
    </fieldset>
  )
}

/** The photo of the invoice, or a link when it is a PDF, which a browser on a phone does not draw. */
function InvoiceFile({ invoice }: { invoice: SupplierInvoice }) {
  const { file_url: url, content_type: type } = invoice
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-3 border-2 border-ink bg-paper p-3 lg:min-h-[32.5rem]">
      {url === null ? (
        <p>El archivo no está disponible.</p>
      ) : (
        <>
          {type !== 'application/pdf' && (
            <img src={url} alt="Foto de la factura" className="max-h-[40rem] max-w-full" />
          )}
          <a href={url} className="text-naranja-text underline">
            Descargar el archivo
          </a>
        </>
      )}
    </div>
  )
}

/** The invoice as it was read, beside its photo, for the owner to correct and accept. A decided one is only shown. */
export function InvoiceReview({
  invoice,
  onDone,
  onClose,
}: {
  invoice: SupplierInvoice
  onDone: (words: string) => void
  onClose: () => void
}) {
  const stock = useResource(loadStock)
  const orders = useResource(loadOrders)
  const items = (stock.data ?? []).filter((item) => item.archived_at === null)
  const [values, setValues] = useState<Record<InvoiceField, string>>({
    supplier_name: invoice.supplier_name ?? '',
    invoice_number: invoice.invoice_number ?? '',
    issue_date: invoice.issue_date ?? '',
    total_cents: invoice.total_cents === null ? '' : formatEuros(invoice.total_cents),
  })
  const [checked, setChecked] = useState<string[]>([])
  const [orderId, setOrderId] = useState(invoice.purchase_order_id ?? '')
  const [lines, setLines] = useState<TypedLine[]>(
    invoice.lines.length ? invoice.lines.map(typedLine) : [EMPTY],
  )
  const { saving, status, run, refuse } = useSave()
  const isDraft = invoice.status === 'draft'
  const doubts = isDraft ? doubtfulFields(invoice).filter((name) => !checked.includes(name)) : []
  const check = (name: string) => setChecked([...checked, name])
  const placed = (orders.data ?? []).filter(
    (order) => order.status !== 'draft' || order.id === orderId,
  )

  const save = (event: FormEvent) => {
    event.preventDefault()
    const totalCents = parseEuros(values.total_cents)
    if (totalCents === null) return refuse('El total es un importe en euros, como 121,00.')
    if (lines.length === 0) return refuse('La factura necesita al menos una línea.')
    const read: ConfirmedInvoice['lines'] = []
    for (const [index, line] of lines.entries()) {
      const item = items.find((candidate) => candidate.id === line.itemId)
      const checkedLine = line.itemId && !item ? null : readLine(line, item)
      if (checkedLine === null) return refuse(`Revisa los datos de la línea ${index + 1}.`)
      read.push(checkedLine)
    }
    void run(async () => {
      await confirmInvoice(invoice.id, {
        supplier_name: values.supplier_name.trim(),
        invoice_number: values.invoice_number.trim(),
        issue_date: values.issue_date,
        total_cents: totalCents,
        purchase_order_id: orderId || null,
        lines: read,
      })
      onDone('Factura aceptada')
    })
  }

  const reject = () =>
    void run(async () => {
      await rejectInvoice(invoice.id)
      onDone('Factura rechazada')
    })

  const row = (field: InvoiceField, extra: object) => {
    const name = FIELD_LABELS[field]
    const confidence = invoice.confidence[field]
    const isDoubtful = doubts.includes(name)
    return (
      <tr key={field}>
        <th scope="row" className={CELL}>
          {name}
        </th>
        <td className={CELL}>
          <input
            required
            aria-label={name}
            value={values[field]}
            onChange={(change) => {
              setValues({ ...values, [field]: change.target.value })
              check(name)
            }}
            className={`${INPUT} ${isDoubtful ? 'border-vino text-vino' : ''}`}
            {...extra}
          />
        </td>
        <td className={CELL}>{confidence === null ? '—' : <Confidence value={confidence} />}</td>
        <td className={CELL}>
          {isDoubtful ? (
            <button
              type="button"
              aria-label={`${name}: corregido`}
              onClick={() => check(name)}
              className="min-h-11 border-2 border-ink bg-paper px-3"
            >
              Corregido
            </button>
          ) : (
            confidence !== null && <Tag tone="ok">OK</Tag>
          )}
        </td>
      </tr>
    )
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <InvoiceFile invoice={invoice} />
      <Block id="revision" title={`Revisión · ${invoice.invoice_number ?? 'sin leer'}`}>
        <form aria-label="Factura de proveedor" onSubmit={save} className="flex flex-col gap-4">
          {invoice.ocr === 'failed' && isDraft && (
            <p role="alert" className="font-bold">
              No se pudo leer la factura. Escribe los datos a mano.
            </p>
          )}
          {stock.error && (
            <p role="alert" className="text-vino">
              No se pudieron cargar los artículos del stock. Cierra la factura y ábrela otra vez.
            </p>
          )}
          <fieldset disabled={!isDraft} className="flex min-w-0 flex-col gap-4">
            <legend className="sr-only">Datos de la factura</legend>
            <DataTable fits headings={['Campo', 'Valor leído', 'Confianza', 'Revisión']}>
              {row('supplier_name', { maxLength: 120 })}
              {row('invoice_number', { maxLength: 60 })}
              {row('issue_date', { type: 'date' })}
              {row('total_cents', { inputMode: 'decimal' })}
              <tr>
                <th scope="row" className={CELL}>
                  Pedido vinculado
                </th>
                <td colSpan={3} className={CELL}>
                  <select
                    aria-label="Pedido vinculado"
                    value={orderId}
                    onChange={(change) => setOrderId(change.target.value)}
                    className={INPUT}
                  >
                    <option value="">Sin pedido</option>
                    {placed.map((order) => (
                      <option key={order.id} value={order.id}>
                        {`${orderCode(order)} · ${order.supplier_name} · ${linesText(order)}`}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            </DataTable>
            {lines.map((line, index) => (
              <LineFields
                key={index}
                line={line}
                number={index + 1}
                items={items}
                confidence={invoice.lines[index]?.confidence ?? null}
                onChange={(change) =>
                  setLines(lines.map((row, i) => (i === index ? { ...row, ...change } : row)))
                }
                onRemove={() => setLines(lines.filter((_, i) => i !== index))}
              />
            ))}
            {isDraft && (
              <>
                <button
                  type="button"
                  onClick={() => setLines([...lines, EMPTY])}
                  className={`${SECONDARY} self-start`}
                >
                  Añadir línea
                </button>
                <p className="[font:var(--text-small)] text-ink-muted">
                  Al aceptar, el precio de cada artículo del stock pasa a ser el de esta factura.
                </p>
              </>
            )}
          </fieldset>
          {doubts.length > 0 && (
            <Warning>
              {`${fieldCount(doubts.length)} con confianza baja: revisa ${doubts.join(', ')}.`}
            </Warning>
          )}
          {status}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={onClose} className={SECONDARY}>
              Cerrar
            </button>
            {isDraft && (
              <>
                <button type="button" disabled={saving} onClick={reject} className={SECONDARY}>
                  Rechazar
                </button>
                <button type="submit" disabled={saving} className={PRIMARY}>
                  Aceptar y contabilizar
                </button>
              </>
            )}
          </div>
        </form>
      </Block>
    </div>
  )
}
