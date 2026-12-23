import { isRecord } from '../../auth/device'
import { ask, bodyOf, explain } from '../api/ask'
import { texts } from '../hours/hours-api'

export type NewShift = {
  /** null for a shift nobody covers yet. */
  staff_id: string | null
  role: string
  starts_at: string
  ends_at: string
}
export type Shift = NewShift & { id: string; staff_name: string | null }
export type Person = { id: string; name: string }
export type Rota = {
  week: string
  published_at: string | null
  shifts: Shift[]
  people: Person[]
}
export type MyRota = { shifts: Shift[]; has_calendar: boolean }

const REFUSALS = {
  shifts_overlap: 'Una persona tiene dos turnos a la vez.',
  not_found: 'Alguna persona ya no está en el equipo. Quita sus turnos.',
}

const isTextOrNull = (value: unknown) => value === null || typeof value === 'string'

const isShift = (row: unknown): row is Shift =>
  isRecord(row) &&
  texts(row, 'id', 'role', 'starts_at', 'ends_at') &&
  isTextOrNull(row.staff_id) &&
  isTextOrNull(row.staff_name)

const isPerson = (row: unknown): row is Person => isRecord(row) && texts(row, 'id', 'name')

const isShifts = (value: unknown): value is Shift[] => Array.isArray(value) && value.every(isShift)

const isRota = (body: unknown): body is Rota =>
  isRecord(body) &&
  texts(body, 'week') &&
  isTextOrNull(body.published_at) &&
  isShifts(body.shifts) &&
  Array.isArray(body.people) &&
  body.people.every(isPerson)

const isMyRota = (body: unknown): body is MyRota =>
  isRecord(body) && isShifts(body.shifts) && typeof body.has_calendar === 'boolean'

const isFeed = (body: unknown): body is { url: string } => isRecord(body) && texts(body, 'url')

/** The published rota of the week that starts on a Monday (YYYY-MM-DD). */
export const loadRota = async (week: string) =>
  bodyOf(await ask(`/api/v1/rota?week=${week}`), isRota)

/** Replaces the rota of a week. */
export async function publishRota(week: string, shifts: NewShift[]): Promise<Rota> {
  const answer = await ask('/api/v1/rota', 'PUT', { week, shifts })
  explain(answer, REFUSALS)
  return bodyOf(answer, isRota)
}

/** The shifts of the signed-in person that have not ended. */
export const loadMyRota = async () => bodyOf(await ask('/api/v1/me/rota'), isMyRota)

/** Makes a new address for one's calendar. The one before stops working. */
export const createCalendar = async () =>
  bodyOf(await ask('/api/v1/me/rota/calendar', 'POST'), isFeed).url
