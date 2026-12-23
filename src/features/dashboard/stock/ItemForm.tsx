import { useState, type FormEvent } from 'react'
import { CHECK, INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { CloseButton, TeamDialog } from '../team/TeamDialog'
import { isBarcode } from './barcode'
import { SwitchRow } from '../SwitchRow'
import { CameraScanner, hasCameraScanner } from './CameraScanner'
import { CAPTION } from './parts'
import { portionText, toAmount, toMilli, UNIT_LABELS, type StockUnit } from './quantity'
import { changeItem, createItem, type StockItem, type Supplier } from './stock-api'

const CONFLICTS = {
  duplicate_name: 'Ya hay un artículo con ese nombre.',
  duplicate_barcode: 'Otro artículo tiene ese código de barras.',
  unit_locked: 'No se puede cambiar la unidad de un artículo con existencias.',
}

const SCAN_ICON = (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4M7 8v8M11 8v8M14 8v8M17 8v8" />
  </svg>
)

/** The dishes that take the item and how much: "Pulpo á feira (250 g · 130 g)". */
function usedIn({ portions, unit }: StockItem): string {
  if (portions.length === 0) return 'Ningún plato lo usa todavía.'
  return portions
    .map(({ dish, quantities_milli: amounts }) => {
      return `${dish} (${amounts.map((amount) => portionText(amount, unit)).join(' · ')})`
    })
    .join(' · ')
}

/** The form to create a stock item, or to edit one when item is given. */
export function ItemForm({
  item,
  suppliers,
  onDone,
  onCancel,
}: {
  item: StockItem | null
  suppliers: Supplier[]
  onDone: () => void
  onCancel: () => void
}) {
  const [name, setName] = useState(item?.name ?? '')
  const [unit, setUnit] = useState<StockUnit>(item?.unit ?? 'unit')
  const [minimum, setMinimum] = useState(item ? toAmount(item.min_level_milli, item.unit) : '')
  const [tracking, setTracking] = useState(item?.tracking ?? true)
  const [supplierId, setSupplierId] = useState(item?.supplier_id ?? '')
  const [barcode, setBarcode] = useState(item?.barcode ?? '')
  const [scanning, setScanning] = useState(false)
  const [scanned, setScanned] = useState('')
  const [archived, setArchived] = useState(item?.archived_at != null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const title = item ? 'Editar artículo' : 'Nuevo artículo'

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const minLevel = toMilli(minimum, unit)
    if (minLevel === null) return setProblem('El mínimo es un número de 0 en adelante.')
    const code = barcode.trim()
    if (code && !isBarcode(code)) return setProblem('El código de barras no es válido.')
    const fields = {
      name: name.trim(),
      unit,
      min_level_milli: minLevel,
      tracking,
      supplier_id: supplierId || null,
    }
    setBusy(true)
    try {
      const result = item
        ? await changeItem(item.id, { ...fields, archived, barcode: code || null })
        : await createItem(fields)
      if (typeof result === 'string') return setProblem(CONFLICTS[result])
      onDone()
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <TeamDialog label={item?.name ?? title} drawer wide onClose={onCancel}>
      <form aria-label={title} onSubmit={save} className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <p className={`${CAPTION} text-ink-muted`}>{title}</p>
            <h2 className="[font:var(--text-heading)]">{item?.name ?? title}</h2>
          </div>
          <CloseButton onClick={onCancel} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={`${LABEL} sm:col-span-2`}>
            Nombre
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT}
            />
          </label>
          <label className={LABEL}>
            Unidad
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as StockUnit)}
              className={INPUT}
            >
              {(Object.keys(UNIT_LABELS) as StockUnit[]).map((key) => (
                <option key={key} value={key}>
                  {UNIT_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-1">
            <label className={LABEL}>
              {`Mínimo (${UNIT_LABELS[unit]})`}
              <input
                inputMode="decimal"
                aria-describedby="stock-minimum-hint"
                value={minimum}
                onChange={(e) => setMinimum(e.target.value)}
                className={INPUT}
              />
            </label>
            <span id="stock-minimum-hint" className="[font:var(--text-small)]">
              Por debajo, va a la lista de la compra
            </span>
          </div>
          <label className={LABEL}>
            Proveedor
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className={INPUT}
            >
              <option value="">Sin proveedor</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {item && (
          <div className="flex flex-col gap-2">
            <div className="flex items-end gap-2">
              <label className={`${LABEL} flex-1`}>
                Código de barras
                <input
                  inputMode="numeric"
                  maxLength={13}
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className={INPUT}
                />
              </label>
              {hasCameraScanner() && (
                <button
                  type="button"
                  aria-label="Escanear"
                  aria-pressed={scanning}
                  onClick={() => setScanning(!scanning)}
                  className="flex size-11 shrink-0 items-center justify-center border-2 border-ink bg-paper"
                >
                  {SCAN_ICON}
                </button>
              )}
            </div>
            {scanning && (
              <CameraScanner
                onRead={(code) => {
                  setScanning(false)
                  setBarcode(code)
                  setScanned(`Código leído: ${code}. Guarda para dejarlo en el artículo.`)
                }}
                onFailure={() => {
                  setScanning(false)
                  setScanned('No se pudo abrir la cámara. Escribe el código.')
                }}
              />
            )}
            {scanned && (
              <p role="status" className="[font:var(--text-small)]">
                {scanned}
              </p>
            )}
          </div>
        )}
        <SwitchRow
          title="Controlar stock"
          help="Descuenta con cada venta según la receta"
          on={tracking}
          onToggle={() => setTracking(!tracking)}
        />
        {item && (
          <label className={CHECK}>
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
            />
            Archivar
          </label>
        )}
        {item && (
          <div className="flex flex-col gap-2">
            <p className={`${CAPTION} text-ink-muted`}>Se usa en</p>
            <p className="[font:var(--text-small)]">{usedIn(item)}</p>
          </div>
        )}
        {problem && (
          <p role="alert" className="font-bold">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-3 border-t-2 border-ink pt-4">
          <button type="button" onClick={onCancel} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={busy} className={PRIMARY}>
            Guardar
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}
