import { AUTH_PATH, attempt, errorDetail, send } from '../../shared/api/http'
import { parseDate, retryAfterSeconds } from './device'

/** A person the tablet can switch to, as GET /people lists them. */
export type SwitchablePerson = {
  id: string
  displayName: string
  roleName: string
  isSelf: boolean
}

export type PeopleOutcome =
  { ok: true; people: SwitchablePerson[] } | { ok: false; kind: 'session-ended' | 'failed' }

/** The API answers with no profile: only whether the switch worked and why it did not. */
export type SwitchOutcome =
  | { ok: true }
  | { ok: false; kind: 'wrong'; attemptsLeft: number | null }
  | { ok: false; kind: 'locked'; lockedUntil: Date | null }
  | { ok: false; kind: 'rate-limited'; retryAfterSeconds: number }
  | { ok: false; kind: 'session-ended' }
  | { ok: false; kind: 'failed' }

export const SWITCH_PATH = `${AUTH_PATH}/switch`
export const PEOPLE_PATH = `${AUTH_PATH}/people`

const STAFF_ID_FORMAT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PIN_FORMAT = /^\d{4,8}$/
const MAX_PEOPLE = 100
const MAX_NAME_LENGTH = 120
const MAX_ROLE_LENGTH = 32
const FAILED: PeopleOutcome = { ok: false, kind: 'failed' }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function isBoundedText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim() !== '' && value.length <= max
}

function toPerson(value: unknown): SwitchablePerson | undefined {
  if (!isRecord(value)) return undefined
  const { id, display_name: displayName, role_name: roleName, is_self: isSelf } = value
  const valid =
    typeof id === 'string' &&
    STAFF_ID_FORMAT.test(id) &&
    isBoundedText(displayName, MAX_NAME_LENGTH) &&
    isBoundedText(roleName, MAX_ROLE_LENGTH) &&
    typeof isSelf === 'boolean'
  return valid ? { id, displayName, roleName, isSelf } : undefined
}

/** One malformed row fails the whole list, so a partial list is never drawn. */
function toPeople(rows: unknown[]): SwitchablePerson[] | undefined {
  const people: SwitchablePerson[] = []
  for (const row of rows) {
    const person = toPerson(row)
    if (!person) return undefined
    people.push(person)
  }
  const ids = new Set(people.map((person) => person.id))
  return ids.size === people.length ? people : undefined
}

function peopleOf(body: unknown): PeopleOutcome {
  const rows = isRecord(body) ? body.people : undefined
  if (!Array.isArray(rows) || rows.length > MAX_PEOPLE) return FAILED
  const people = toPeople(rows)
  return people ? { ok: true, people } : FAILED
}

/** Lists the people the tablet can switch to. A 401 or 403 means the session has ended. */
export async function loadPeople(): Promise<PeopleOutcome> {
  const response = await send(PEOPLE_PATH, { cache: 'no-store' })
  if (!response) return FAILED
  if (response.status === 401 || response.status === 403) {
    return { ok: false, kind: 'session-ended' }
  }
  if (response.status !== 200) return FAILED
  return peopleOf(await response.json().catch(() => undefined))
}

function attemptsOf(body: unknown): number | null {
  const left = errorDetail(body, 'attempts_left')
  return typeof left === 'number' && Number.isInteger(left) && left >= 0 ? left : null
}

/** A wrong PIN and a lock keep the PIN screen; a session that has ended leads to sign-in. */
function refusal(response: Response, body: unknown): SwitchOutcome {
  if (response.status === 423) {
    return {
      ok: false,
      kind: 'locked',
      lockedUntil: parseDate(errorDetail(body, 'locked_until')),
    }
  }
  if (response.status === 429) {
    return { ok: false, kind: 'rate-limited', retryAfterSeconds: retryAfterSeconds(response) }
  }
  if (response.status === 401 && errorDetail(body, 'code') === 'wrong_pin') {
    return { ok: false, kind: 'wrong', attemptsLeft: attemptsOf(body) }
  }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, kind: 'session-ended' }
  }
  return { ok: false, kind: 'failed' }
}

/** Switches the tablet to the person with this staff id, after their PIN. Malformed input is never sent. */
export async function switchPerson(staffId: string, pin: string): Promise<SwitchOutcome> {
  if (!STAFF_ID_FORMAT.test(staffId) || !PIN_FORMAT.test(pin)) return { ok: false, kind: 'failed' }
  const response = await attempt(SWITCH_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staff_id: staffId, pin }),
  })
  if (!(response instanceof Response)) return { ok: false, kind: 'failed' }
  if (response.ok) return { ok: true }
  return refusal(response, await response.json().catch(() => undefined))
}
