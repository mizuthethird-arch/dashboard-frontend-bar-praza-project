/** Every date and money value the dashboard shows is written for the bar's zone and locale. */

const VENUE_ZONE = 'Europe/Madrid'
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** Cents as euros in es-ES: 7150 → "71,50 €". */
export function euro(cents: number): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100)
}

/** A cent amount as a bare number in es-ES, for prices joined with " / ". */
export function price(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

/** The venue clock time of an instant: "21:10". */
export function hourMinute(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: VENUE_ZONE,
  }).format(new Date(iso))
}

/** The business date in capitals, in Spanish: "2026-10-19" → "LUNES 19 OCT". */
export function businessDateLabel(date: string): string {
  const match = DATE_PATTERN.exec(date)
  if (!match) throw new Error('the business date is not a date')
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const at = new Date(Date.UTC(year, month - 1, day))
  if (at.getUTCFullYear() !== year || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day) {
    throw new Error('the business date is not a date')
  }
  const weekday = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(at)
  const shortMonth = new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'UTC' })
    .format(at)
    .replace('.', '')
  return `${weekday} ${day} ${shortMonth}`.toUpperCase()
}

/** How long a pause lasts, as the badge words it: "hasta 21:50", or "resto del día" with no end. */
export function untilLabel(until: string | null): string {
  return until === null ? 'resto del día' : `hasta ${hourMinute(until)}`
}

const ALLERGEN_NAMES: Record<string, string> = {
  moluscos: 'Moluscos',
  huevo: 'Huevo',
  gluten: 'Gluten',
  leche: 'Leche',
  pescado: 'Pescado',
  crustaceos: 'Crustáceos',
  cacahuetes: 'Cacahuetes',
  soja: 'Soja',
  frutos_secos: 'Frutos de cáscara',
  apio: 'Apio',
  mostaza: 'Mostaza',
  sesamo: 'Sésamo',
  sulfitos: 'Sulfitos',
  altramuces: 'Altramuces',
}

/** The allergen names in Spanish, joined the way the design writes them. */
export function allergenText(allergens: readonly string[]): string {
  if (allergens.length === 0) return '—'
  return allergens
    .map((slug) => (Object.hasOwn(ALLERGEN_NAMES, slug) ? ALLERGEN_NAMES[slug] : slug))
    .join(', ')
}

/** The prices of a dish, one per size: "11,00 / 19,00 €". */
export function priceText(prices: readonly number[]): string {
  return `${prices.map(price).join(' / ')} €`
}
