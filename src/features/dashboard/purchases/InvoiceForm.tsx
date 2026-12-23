import { useState, type FormEvent } from 'react'
import { formatEuros, parseEuros } from '../../catalog/dish-form'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { FORM } from '../stock/parts'
import { toAmount, toMilli, UNIT_LABELS } from '../stock/quantity'
import { loadStock, type StockItem } from '../stock/stock-api'
import { useResource } from '../use-resource'
import {
  confirmInvoice,
  type ConfirmedInvoice,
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

function LineFields({
  line,
  number,
  items,
  onChange,
  onRemove,
}: {
  line: TypedLine
  number: number
  items: StockItem[]
  onChange: (change: Partial<TypedLine>) => void
  onRemove: () => void
}) {
  const item = items.find((candidate) => candidate.id === line.itemId)
  return (
    <fieldset className="grid gap-3 border-2 border-ink p-3 sm:grid-cols-2 xl:grid-cols-3">
      <legend className="px-1 font-bold">{`Línea ${number}`}</legend>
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

/** The draft of an invoice for the owner to correct and confirm. A confirmed one is only shown. */
export function InvoiceForm({
  invoice,
  onClose,
}: {
  invoice: SupplierInvoice
  onClose: () => void
}) {
  const stock = useResource(loadStock)
  const items = (stock.data ?? []).filter((item) => item.archived_at === null)
  const [supplier, setSupplier] = useState(invoice.supplier_name ?? '')
  const [number, setNumber] = useState(invoice.invoice_number ?? '')
  const [date, setDate] = useState(invoice.issue_date ?? '')
  const [total, setTotal] = useState(
    invoice.total_cents === null ? '' : formatEuros(invoice.total_cents),
  )
  const [lines, setLines] = useState<TypedLine[]>(
    invoice.lines.length ? invoice.lines.map(typedLine) : [EMPTY],
  )
  const { saving, status, run, refuse } = useSave()
  const isConfirmed = invoice.status === 'confirmed'

  const save = (event: FormEvent) => {
    event.preventDefault()
    const totalCents = parseEuros(total)
    if (totalCents === null) return refuse('El total es un importe en euros, como 121,00.')
    if (lines.length === 0) return refuse('La factura necesita al menos una línea.')
    const read: ConfirmedInvoice['lines'] = []
    for (const [index, line] of lines.entries()) {
      const item = items.find((candidate) => candidate.id === line.itemId)
      const checked = line.itemId && !item ? null : readLine(line, item)
      if (checked === null) return refuse(`Revisa los datos de la línea ${index + 1}.`)
      read.push(checked)
    }
    void run(async () => {
      await confirmInvoice(invoice.id, {
        supplier_name: supplier.trim(),
        invoice_number: number.trim(),
        issue_date: date,
        total_cents: totalCents,
        lines: read,
      })
      onClose()
    })
  }

  const field = (label: string, value: string, set: (text: string) => void, extra = {}) => (
    <label className={LABEL}>
      {label}
      <input
        required
        value={value}
        onChange={(change) => set(change.target.value)}
        className={INPUT}
        {...extra}
      />
    </label>
  )

  return (
    <form aria-label="Factura de proveedor" onSubmit={save} className={FORM}>
      {invoice.ocr === 'failed' && !isConfirmed && (
        <p role="alert" className="font-bold">
          No se pudo leer la factura. Escribe los datos a mano.
        </p>
      )}
      {invoice.file_url && (
        <a href={invoice.file_url} className="text-naranja-text underline">
          Descargar el archivo
        </a>
      )}
      {stock.error && (
        <p role="alert" className="text-vino">
          No se pudieron cargar los artículos del stock. Cierra la factura y ábrela otra vez.
        </p>
      )}
      <fieldset disabled={isConfirmed} className="flex flex-col gap-4">
        <legend className="sr-only">Datos de la factura</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('Proveedor', supplier, setSupplier, { maxLength: 120 })}
          {field('Número de factura', number, setNumber, { maxLength: 60 })}
          {field('Fecha', date, setDate, { type: 'date' })}
          {field('Total (€)', total, setTotal, { inputMode: 'decimal' })}
        </div>
        {lines.map((line, index) => (
          <LineFields
            key={index}
            line={line}
            number={index + 1}
            items={items}
            onChange={(change) =>
              setLines(lines.map((row, i) => (i === index ? { ...row, ...change } : row)))
            }
            onRemove={() => setLines(lines.filter((_, i) => i !== index))}
          />
        ))}
        {!isConfirmed && (
          <>
            <button
              type="button"
              onClick={() => setLines([...lines, EMPTY])}
              className={`${SECONDARY} self-start`}
            >
              Añadir línea
            </button>
            <p className="[font:var(--text-small)]">
              Al confirmar, el precio de cada artículo del stock pasa a ser el de esta factura.
            </p>
          </>
        )}
      </fieldset>
      {status}
      <div className="flex flex-wrap gap-3">
        {!isConfirmed && (
          <button type="submit" disabled={saving} className={PRIMARY}>
            Confirmar factura
          </button>
        )}
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cerrar
        </button>
      </div>
    </form>
  )
}
