import { shiftDate, thisMonth, type Period } from './business-date'

const MAX_DAYS = 366
const DAY = 86_400_000
const MINUS = '−'
const monthName = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', month: 'short' })

export type PeriodChoice = 'today' | 'week' | 'month' | 'custom'

function daysIn(period: Period): number {
  return (Date.parse(period.to) - Date.parse(period.from)) / DAY + 1
}

/** The period of a quick choice: today, the last 7 days, or the month so far. */
export function periodFor(choice: Exclude<PeriodChoice, 'custom'>, today: string): Period {
  if (choice === 'today') return { from: today, to: today }
  if (choice === 'week') return { from: shiftDate(today, -6), to: today }
  return thisMonth(today)
}

/** The same number of days right before the period, to compare with. */
export function previousPeriod(period: Period): Period {
  return { from: shiftDate(period.from, -daysIn(period)), to: shiftDate(period.from, -1) }
}

/** A period needs both dates, in order, and at most 366 days. */
export function isValidPeriod(period: Period): boolean {
  if (!period.from || !period.to || period.from > period.to) return false
  return daysIn(period) <= MAX_DAYS
}

function dayMonth(date: string): { day: string; month: string } {
  const at = new Date(`${date}T12:00:00Z`)
  return { day: String(at.getUTCDate()), month: monthName.format(at).replace('.', '') }
}

/** A period as the panel writes it: "21 nov", "15–21 nov" or "30 nov–6 dic". */
export function periodText(period: Period): string {
  const from = dayMonth(period.from)
  const to = dayMonth(period.to)
  if (period.from === period.to) return `${to.day} ${to.month}`
  if (from.month === to.month) return `${from.day}–${to.day} ${to.month}`
  return `${from.day} ${from.month}–${to.day} ${to.month}`
}

function signed(value: number, unit: string): string {
  if (value === 0) return `0${unit}`
  return `${value > 0 ? '+' : MINUS}${Math.abs(value)}${unit}`
}

/** The percent change from `before` to `now`, or null when there is nothing to compare with. */
export function changeText(now: number | null, before: number | null): string | null {
  if (now === null || before === null || before === 0) return null
  return signed(Math.round(((now - before) / before) * 100), ' %')
}

/** The change in percentage points, or null when one side has no value. */
export function pointsText(now: number | null, before: number | null): string | null {
  if (now === null || before === null) return null
  return signed(now - before, ' pts')
}
