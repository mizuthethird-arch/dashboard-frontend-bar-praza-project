const madridParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
})

const dayName = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

const CLOSE_OF_DAY_HOUR = 2

/** The date days after (or before) a YYYY-MM-DD date. */
export function shiftDate(date: string, days: number): string {
  const at = new Date(`${date}T00:00:00Z`)
  at.setUTCDate(at.getUTCDate() + days)
  return at.toISOString().slice(0, 10)
}

/** The bar's business date of an instant: until the 02:00 close, the night belongs to the day before. */
export function madridBusinessDate(at: Date): string {
  const parts = Object.fromEntries(
    madridParts.formatToParts(at).map((part) => [part.type, part.value]),
  )
  const date = `${String(parts.year)}-${String(parts.month)}-${String(parts.day)}`
  return Number(parts.hour) < CLOSE_OF_DAY_HOUR ? shiftDate(date, -1) : date
}

/** The `count` dates that end on `last`, oldest first. */
export function lastDays(last: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => shiftDate(last, index - count + 1))
}

/** A date as the panel writes it: "sáb 21 nov". */
export function shortDay(date: string): string {
  return dayName.format(new Date(`${date}T12:00:00Z`)).replace(/[.,]/g, '')
}
