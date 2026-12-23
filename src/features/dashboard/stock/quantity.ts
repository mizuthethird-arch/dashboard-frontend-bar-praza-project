export type StockUnit = 'g' | 'ml' | 'unit'

/** How the bar names each unit: grams are counted in kg, millilitres in l, pieces in ud. */
export const UNIT_LABELS: Record<StockUnit, string> = { g: 'kg', ml: 'l', unit: 'ud' }

/** Thousandths of the stored unit in one shown unit (1 kg is 1,000,000 thousandths of a gram). */
const PER_SHOWN: Record<StockUnit, number> = { g: 1_000_000, ml: 1_000_000, unit: 1_000 }

/** The typed amount for a quantity in thousandths: 1,2 for 1,200,000 g. */
export function toAmount(milli: number, unit: StockUnit): string {
  return String(milli / PER_SHOWN[unit]).replace('.', ',')
}

/** A quantity in thousandths as the bar reads it: 1,2 kg. */
export function quantityText(milli: number, unit: StockUnit): string {
  return `${toAmount(milli, unit)} ${UNIT_LABELS[unit]}`
}

/** What one portion takes, in the small unit a recipe is written in: 250 g. */
export function portionText(milli: number, unit: StockUnit): string {
  return `${String(milli / 1_000).replace('.', ',')} ${unit === 'unit' ? 'ud' : unit}`
}

/** What the person typed in kg, l or ud, in thousandths of the stored unit; null when it is not a number from 0. */
export function toMilli(text: string, unit: StockUnit): number | null {
  const clean = text.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(clean)) return null
  return Math.round(Number(clean) * PER_SHOWN[unit])
}
