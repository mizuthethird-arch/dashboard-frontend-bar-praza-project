import { shortDay } from '../reports/business-date'
import type { TimeEntry } from './timeclock-api'

const LOCAL = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Madrid',
  dateStyle: 'short',
  timeStyle: 'short',
})
const MONTH = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const MINUTE_MS = 60_000

/** An instant as Madrid wall time, YYYY-MM-DDTHH:MM, the value of a datetime-local field. */
export const madridLocal = (at: string | Date) => LOCAL.format(new Date(at)).replace(' ', 'T')

/** The ISO instant of a Madrid wall time. */
export function fromMadridLocal(local: string): string {
  const wall = Date.parse(`${local}Z`)
  const offsetAt = (at: number) => Date.parse(`${madridLocal(new Date(at))}Z`) - at
  return new Date(wall - offsetAt(wall - offsetAt(wall))).toISOString()
}

export const dayOf = (at: string) => shortDay(madridLocal(at).slice(0, 10))
export const timeOf = (at: string | Date) => madridLocal(at).slice(11)
export const thisMonth = () => madridLocal(new Date()).slice(0, 7)

/** The month `count` months before a YYYY-MM month. */
export function monthsBefore(month: string, count: number): string {
  const at = new Date(`${month}-01T00:00:00Z`)
  at.setUTCMonth(at.getUTCMonth() - count)
  return at.toISOString().slice(0, 7)
}

export const monthName = (month: string) =>
  MONTH.format(new Date(`${month}-01T00:00:00Z`)).replace(' de ', ' ')

/** Minutes from the clock-in to the clock-out, or to now while the entry is open. */
export function minutesOf({ clock_in_at: from, clock_out_at: to }: TimeEntry): number {
  const end = to ? Date.parse(to) : Date.now()
  return Math.floor((end - Date.parse(from)) / MINUTE_MS)
}

export const durationText = (minutes: number) => `${Math.floor(minutes / 60)} h ${minutes % 60} min`
