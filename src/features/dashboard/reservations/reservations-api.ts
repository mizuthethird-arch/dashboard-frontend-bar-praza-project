import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import { hasList } from '../api/ask'
import { texts } from '../hours/hours-api'

export type ReservationStatus = 'pending' | 'confirmed' | 'seated' | 'no_show' | 'cancelled'
export type Zone = 'inside' | 'terrace' | 'any'
export type Reservation = {
  id: string
  status: ReservationStatus
  name: string
  phone: string | null
  party_size: number
  starts_at: string
  zone: Zone
  table_label: string | null
  note: string | null
  source: 'web' | 'phone' | 'whatsapp' | 'walk_in'
  created_at: string
}
export type ReservationDay = {
  date: string
  count: number
  pending: number
  people: number
  capacity: number
  no_show_pct: number
  waiting: number
  items: Reservation[]
}
export type WeekItem = Pick<Reservation, 'id' | 'status' | 'name' | 'party_size' | 'starts_at'>
export type WeekDay = {
  date: string
  count: number
  pending: number
  people: number
  items: WeekItem[]
}
export type NewReservation = {
  name: string
  phone?: string
  party_size: number
  starts_at: string
  zone: Zone
  table_label?: string
  note?: string
  source: 'phone' | 'whatsapp' | 'walk_in'
  notify: boolean
}
export type ReservationPatch = {
  status?: Exclude<ReservationStatus, 'pending'>
  starts_at?: string
  table_label?: string | null
}
export type BarEvent = {
  id: string
  title: string
  category: string
  starts_at: string
  capacity: number | null
  rsvp_enabled: boolean
}
export type Guest = { id: string; name: string; party_size: number; created_at: string }
export type GuestList = { going: number; items: Guest[] }
export type Waiting = {
  id: string
  contact: string
  channel: 'push' | 'sms' | 'email'
  created_at: string
  notified_at: string | null
}
export type Waitlist = { waiting: number; items: Waiting[] }

const TOTALS = ['count', 'pending', 'people', 'capacity', 'no_show_pct', 'waiting']

const isReservation = (row: unknown): row is Reservation =>
  isRecord(row) &&
  texts(row, 'id', 'status', 'name', 'starts_at', 'zone', 'source', 'created_at') &&
  typeof row.party_size === 'number'

const isWeekItem = (row: unknown): row is WeekItem =>
  isRecord(row) &&
  texts(row, 'id', 'status', 'name', 'starts_at') &&
  typeof row.party_size === 'number'

const isWeekDay = (row: unknown): row is WeekDay =>
  hasList('items', isWeekItem)(row) &&
  texts(row, 'date') &&
  ['count', 'pending', 'people'].every((key) => typeof row[key] === 'number')

const isEvent = (row: unknown): row is BarEvent =>
  isRecord(row) &&
  texts(row, 'id', 'title', 'category', 'starts_at') &&
  typeof row.rsvp_enabled === 'boolean'

const isGuest = (row: unknown): row is Guest =>
  isRecord(row) && texts(row, 'id', 'name', 'created_at') && typeof row.party_size === 'number'

const isWaiting = (row: unknown): row is Waiting =>
  isRecord(row) && texts(row, 'id', 'contact', 'channel', 'created_at')

const path = (id: string) => `/reservations/${encodeURIComponent(id)}`

export async function loadDay(date: string): Promise<ReservationDay> {
  const body = await callService(`/reservations?date=${date}`)
  if (!hasList('items', isReservation)(body)) throw new ApiError('contract')
  if (!TOTALS.every((key) => typeof body[key] === 'number')) throw new ApiError('contract')
  return body as ReservationDay
}

/** The seven days of the week a date is in, Monday first. */
export async function loadWeek(date: string): Promise<WeekDay[]> {
  const body = await callService(`/reservations/week?date=${date}`)
  if (!hasList('days', isWeekDay)(body)) throw new ApiError('contract')
  const days = body.days as WeekDay[]
  if (days.length !== 7) throw new ApiError('contract')
  return days
}

export const createReservation = (input: NewReservation, idempotencyKey: string) =>
  callService('/reservations/manual', { method: 'POST', body: input, idempotencyKey })

export const changeReservation = (id: string, patch: ReservationPatch) =>
  callService(path(id), { method: 'PATCH', body: patch })

/** The published events of the agenda, the next one first. */
export async function loadBarEvents(): Promise<BarEvent[]> {
  const body = await callService('/events')
  if (!hasList('items', isEvent)(body)) throw new ApiError('contract')
  const events = body.items as BarEvent[]
  return events.sort((a, b) => a.starts_at.localeCompare(b.starts_at))
}

export async function loadGuests(eventId: string): Promise<GuestList> {
  const body = await callService(`/events/${encodeURIComponent(eventId)}/rsvps`)
  if (!hasList('items', isGuest)(body) || typeof body.going !== 'number') {
    throw new ApiError('contract')
  }
  return body as GuestList
}

export async function loadWaitlist(): Promise<Waitlist> {
  const body = await callService('/waitlist')
  if (!hasList('items', isWaiting)(body) || typeof body.waiting !== 'number') {
    throw new ApiError('contract')
  }
  return body as Waitlist
}

/** Tells everyone who waits that the orders are back. Answers how many were told and how many failed. */
export async function notifyWaitlist(): Promise<{ notified: number; failed: number }> {
  const body = await callService('/waitlist/notify', { method: 'POST' })
  if (!isRecord(body) || typeof body.notified !== 'number' || typeof body.failed !== 'number') {
    throw new ApiError('contract')
  }
  return { notified: body.notified, failed: body.failed }
}
