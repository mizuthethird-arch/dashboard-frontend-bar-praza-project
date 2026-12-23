import { shiftDate, shortDay } from '../reports/business-date'
import { fromMadridLocal, madridLocal } from '../timeclock/format'
import type { NewShift, Person } from './rota-api'

export const ROLES = ['Sala y barra', 'Cocina', 'Encargado'] as const

const HOUR_MS = 3_600_000
const DAYS = [0, 1, 2, 3, 4, 5, 6]

/** The Monday of the week a day (YYYY-MM-DD) is in. */
export function mondayOf(day: string): string {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay()
  return shiftDate(day, -((weekday + 6) % 7))
}

export const thisWeek = () => mondayOf(madridLocal(new Date()).slice(0, 10))
export const daysOf = (week: string) => DAYS.map((offset) => shiftDate(week, offset))
export const dayOfShift = (shift: NewShift) => madridLocal(shift.starts_at).slice(0, 10)
export const weekText = (week: string) => `${shortDay(week)} a ${shortDay(shiftDate(week, 6))}`
export const byStart = (a: NewShift, b: NewShift) => a.starts_at.localeCompare(b.starts_at)

/** The instants of a shift on a day. One that ends at or before its start ends the next day. */
export function shiftTimes(day: string, from: string, to: string) {
  const lastDay = to <= from ? shiftDate(day, 1) : day
  return {
    starts_at: fromMadridLocal(`${day}T${from}`),
    ends_at: fromMadridLocal(`${lastDay}T${to}`),
  }
}

/** The same shifts seven days later, at the same time on the clock of the bar. */
export function weekLater(shifts: readonly NewShift[]): NewShift[] {
  const later = (at: string) => {
    const [day, time] = madridLocal(at).split('T')
    return fromMadridLocal(`${shiftDate(day, 7)}T${time}`)
  }
  return shifts.map(({ staff_id, role, starts_at, ends_at }) => ({
    staff_id,
    role,
    starts_at: later(starts_at),
    ends_at: later(ends_at),
  }))
}

const hoursOf = (shift: NewShift) =>
  (Date.parse(shift.ends_at) - Date.parse(shift.starts_at)) / HOUR_MS

/** The planned hours of each person of the team, most first. */
export function plannedHours(shifts: readonly NewShift[], people: readonly Person[]) {
  return people
    .map(({ id, name }) => {
      const hours = shifts
        .filter((shift) => shift.staff_id === id)
        .reduce((sum, shift) => sum + hoursOf(shift), 0)
      return { id, name, hours }
    })
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name, 'es'))
}

export const hoursText = (hours: number) =>
  `${hours.toLocaleString('es-ES', { maximumFractionDigits: 2 })} h`
