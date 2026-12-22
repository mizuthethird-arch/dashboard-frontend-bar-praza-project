import { ApiError, errorForStatus, unauthorizedError } from '../../../shared/api/errors'
import { attempt, errorDetail } from '../../../shared/api/http'
import { isRecord, parseDate } from '../../auth/device'
import { texts } from '../hours/hours-api'

export type TimeEntry = {
  id: string
  staff_id: string
  staff_name: string
  clock_in_at: string
  clock_out_at: string | null
  device_id: string | null
  method: 'pin' | 'app' | 'owner'
  edited_by: string | null
  edited_by_name: string | null
  edit_reason: string | null
  corrects_id: string | null
  superseded: boolean
}
export type Person = { id: string; name: string }
export type EntryList = { items: TimeEntry[]; people: Person[] }
export type PunchKind = 'clock-in' | 'clock-out'
export type PunchBody = { pin: string } | { staff_id: string; reason: string }
export type Correction = { clock_in_at?: string; clock_out_at?: string; reason: string }
export type PunchRefusal =
  | { ok: false; kind: 'wrong'; attemptsLeft: number }
  | { ok: false; kind: 'locked'; lockedUntil: Date | null }
  | { ok: false; kind: 'no-pin' }
  | { ok: false; kind: 'conflict' }
export type PunchOutcome = { ok: true; entry: TimeEntry } | PunchRefusal

const ENTRIES = '/api/v1/timeclock/entries'
const METHODS: readonly unknown[] = ['pin', 'app', 'owner']
const OPTIONAL = [
  'clock_out_at',
  'device_id',
  'edited_by',
  'edited_by_name',
  'edit_reason',
  'corrects_id',
]

function isEntry(value: unknown): value is TimeEntry {
  return (
    isRecord(value) &&
    texts(value, 'id', 'staff_id', 'staff_name', 'clock_in_at') &&
    OPTIONAL.every((key) => value[key] === null || typeof value[key] === 'string') &&
    METHODS.includes(value.method) &&
    typeof value.superseded === 'boolean'
  )
}

function toEntry(body: unknown): TimeEntry {
  if (!isEntry(body)) throw new ApiError('contract')
  return body
}

async function request(path: string, method = 'GET', body?: object) {
  const response = await attempt(path, {
    method,
    cache: 'no-store',
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  const answer: unknown = await response.json().catch(() => undefined)
  return { status: response.status, ok: response.ok, answer }
}

/** The entries of a month (YYYY-MM), of everyone the visitor may see or of one person. */
export async function loadEntries(month: string, staffId?: string): Promise<EntryList> {
  const query = new URLSearchParams({ month, ...(staffId && { staff_id: staffId }) })
  const { status, ok, answer } = await request(`${ENTRIES}?${query}`)
  if (!ok) throw errorForStatus(status)
  if (!isRecord(answer) || !Array.isArray(answer.items) || !Array.isArray(answer.people)) {
    throw new ApiError('contract')
  }
  const { items, people } = answer
  if (!people.every((person) => isRecord(person) && texts(person, 'id', 'name'))) {
    throw new ApiError('contract')
  }
  return { items: items.map(toEntry), people }
}

/** Clocks in or out. A wrong PIN is an answer of its own; any other 401 ends the session. */
export async function clock(kind: PunchKind, body: PunchBody): Promise<PunchOutcome> {
  const { status, ok, answer } = await request(`/api/v1/timeclock/${kind}`, 'POST', body)
  if (ok) return { ok, entry: toEntry(answer) }
  const code = errorDetail(answer, 'code')
  if (status === 401 && code === 'wrong_pin') {
    const left = errorDetail(answer, 'attempts_left')
    return { ok, kind: 'wrong', attemptsLeft: typeof left === 'number' ? left : 0 }
  }
  if (status === 401) throw unauthorizedError()
  if (status === 423) {
    return { ok, kind: 'locked', lockedUntil: parseDate(errorDetail(answer, 'locked_until')) }
  }
  if (status === 409) return { ok, kind: code === 'pin_not_set' ? 'no-pin' : 'conflict' }
  throw errorForStatus(status)
}

/** Writes a corrected copy of an entry; the original stays in the record. */
export async function correct(id: string, body: Correction): Promise<TimeEntry> {
  const path = `${ENTRIES}/${encodeURIComponent(id)}`
  const { status, ok, answer } = await request(path, 'PATCH', body)
  if (status === 400) throw new ApiError('invalid')
  if (status === 409) throw new Error('Este registro ya se corrigió. Vuelve a cargar la página.')
  if (!ok) throw errorForStatus(status)
  return toEntry(answer)
}

/** The address of the month's file for an inspection. */
export function exportUrl(month: string, format: 'csv' | 'pdf', staffId?: string): string {
  return `${ENTRIES}?${new URLSearchParams({ month, format, ...(staffId && { staff_id: staffId }) })}`
}
