import type { RecipeLine, RecipeLineInput } from './recipe-api'

/** One row of the recipe table as the person edits it. */
export type RecipeRow = { variantId: string; itemId: string; amount: string }

/** A quantity in thousandths as typed in grams, millilitres or pieces: 250 or 0,5. */
export function recipeAmount(milli: number): string {
  return String(milli / 1000).replace('.', ',')
}

function toMilli(amount: string): number | null {
  const clean = amount.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(clean)) return null
  const milli = Math.round(Number(clean) * 1000)
  return milli > 0 ? milli : null
}

/** The saved lines as rows; lines of a price that was removed are left out. */
export function toRecipeRows(lines: RecipeLine[], variantIds: string[]): RecipeRow[] {
  return lines
    .filter((line) => variantIds.includes(line.variant_id))
    .map((line) => ({
      variantId: line.variant_id,
      itemId: line.stock_item_id,
      amount: recipeAmount(line.quantity_milli),
    }))
}

/** What stops the recipe from being saved, or null when every row is complete. */
export function recipeProblem(rows: RecipeRow[]): string | null {
  if (rows.some((row) => row.itemId === '')) return 'Elige un artículo de stock en cada fila.'
  if (rows.some((row) => toMilli(row.amount) === null))
    return 'La cantidad es un número mayor que 0, como 250 o 0,5.'
  const keys = rows.map((row) => `${row.variantId} ${row.itemId}`)
  if (new Set(keys).size !== keys.length) return 'Cada artículo va una sola vez en cada precio.'
  return null
}

/** The rows as the API takes them. Call it only after recipeProblem answered null. */
export function toRecipeLines(rows: RecipeRow[]): RecipeLineInput[] {
  return rows.map((row) => ({
    variant_id: row.variantId,
    stock_item_id: row.itemId,
    quantity_milli: toMilli(row.amount) ?? 0,
  }))
}
