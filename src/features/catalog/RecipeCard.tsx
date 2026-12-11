import { useEffect, useState } from 'react'
import { loadStock, type StockItem } from '../dashboard/stock/stock-api'
import type { StockUnit } from '../dashboard/stock/quantity'
import { PlusIcon } from './icons'
import { saveRecipe, loadRecipe } from './recipe-api'
import { recipeProblem, toRecipeLines, toRecipeRows, type RecipeRow } from './recipe-form'
import { BUTTON_PRIMARY, BUTTON_SMALL, CARD, CARD_TITLE, ERROR_TEXT, INPUT, NOTE_TEXT } from './ui'

const UNIT_TEXT: Record<StockUnit, string> = { g: 'g', ml: 'ml', unit: 'ud' }
const CELL = 'border-b border-ink-muted p-2 text-left align-middle'

type Variant = { id?: string | undefined; name: string }

/** The recipe of a saved dish: the stock each sale of each price takes. Hidden without stock.manage. */
export function RecipeCard({
  productId,
  productName,
  variants,
}: {
  productId: string
  productName: string
  variants: Variant[]
}) {
  const saved = variants.filter((variant): variant is { id: string; name: string } => !!variant.id)
  const [rows, setRows] = useState<RecipeRow[] | null>(null)
  const [items, setItems] = useState<StockItem[]>([])
  const [hidden, setHidden] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [saving, setSaving] = useState(false)
  const variantIds = saved.map((variant) => variant.id).join(' ')

  useEffect(() => {
    Promise.all([loadRecipe(productId), loadStock()]).then(
      ([lines, stock]) => {
        if (lines === null) return setHidden(true)
        setItems(stock.filter((item) => item.archived_at === null))
        setRows(toRecipeRows(lines, variantIds.split(' ')))
      },
      () => setProblem('No se pudo cargar la receta.'),
    )
  }, [productId, variantIds])

  if (hidden) return null

  const unitOf = (itemId: string) => items.find((item) => item.id === itemId)?.unit
  const change = (index: number, field: keyof RecipeRow, value: string) => {
    setDone(false)
    setRows((current) =>
      (current ?? []).map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    )
  }

  const save = async () => {
    const found = recipeProblem(rows ?? [])
    setProblem(found)
    setDone(false)
    if (found !== null) return
    setSaving(true)
    try {
      const answer = await saveRecipe(productId, productName, toRecipeLines(rows ?? []))
      if (answer === 'unknown_item') {
        setProblem('Un artículo ya no está en el stock. Elige otro y guarda de nuevo.')
      } else {
        setDone(true)
      }
    } catch {
      setProblem('No se pudo guardar la receta. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={CARD} aria-labelledby="dish-recipe">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="dish-recipe" className={CARD_TITLE}>
          Receta · descuento de stock
        </h2>
        {rows !== null && saved.length > 0 && (
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={() =>
              setRows([...rows, { variantId: saved[0]?.id ?? '', itemId: '', amount: '' }])
            }
          >
            <PlusIcon />
            Añadir ingrediente
          </button>
        )}
      </div>
      <p className={NOTE_TEXT}>Cada venta descuenta estas cantidades del stock.</p>
      {rows === null && problem === null && <p className={NOTE_TEXT}>Cargando la receta…</p>}
      {rows !== null && saved.length === 0 && (
        <p className={NOTE_TEXT}>Guarda el plato con sus precios para poder añadir la receta.</p>
      )}
      {rows !== null && saved.length > 0 && rows.length === 0 && (
        <p className={NOTE_TEXT}>Este plato aún no descuenta stock.</p>
      )}
      {rows !== null && saved.length > 0 && (
        <table className="w-full border-collapse [font:var(--text-small)]">
          <thead>
            <tr>
              <th className={CELL}>Variante</th>
              <th className={CELL}>Artículo de stock</th>
              <th className={CELL}>Cantidad</th>
              <th className={CELL}>Unidad</th>
              <th className={CELL}>
                <span className="sr-only">Quitar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const unit = unitOf(row.itemId)
              const n = index + 1
              return (
                <tr key={index}>
                  <td className={CELL}>
                    <select
                      className={INPUT}
                      aria-label={`Precio de la fila ${n}`}
                      value={row.variantId}
                      onChange={(e) => change(index, 'variantId', e.target.value)}
                    >
                      {saved.map((variant) => (
                        <option key={variant.id} value={variant.id}>
                          {variant.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={CELL}>
                    <select
                      className={INPUT}
                      aria-label={`Artículo de la fila ${n}`}
                      value={row.itemId}
                      onChange={(e) => change(index, 'itemId', e.target.value)}
                    >
                      <option value="">Elige un artículo</option>
                      {[...items]
                        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className={CELL}>
                    <input
                      className={INPUT}
                      aria-label={`Cantidad de la fila ${n}`}
                      inputMode="decimal"
                      value={row.amount}
                      onChange={(e) => change(index, 'amount', e.target.value)}
                    />
                  </td>
                  <td className={CELL}>{unit === undefined ? '' : UNIT_TEXT[unit]}</td>
                  <td className={CELL}>
                    <button
                      type="button"
                      className={BUTTON_SMALL}
                      aria-label={`Quitar la fila ${n}`}
                      onClick={() => {
                        setDone(false)
                        setRows(rows.filter((_, i) => i !== index))
                      }}
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {problem !== null && (
        <p role="alert" className={ERROR_TEXT}>
          {problem}
        </p>
      )}
      {done && (
        <p role="status" className={NOTE_TEXT}>
          Receta guardada.
        </p>
      )}
      {rows !== null && saved.length > 0 && (
        <button
          type="button"
          className={`${BUTTON_PRIMARY} self-start`}
          disabled={saving}
          onClick={() => void save()}
        >
          Guardar receta
        </button>
      )}
    </section>
  )
}
