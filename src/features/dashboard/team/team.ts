import { ApiError, errorForStatus, type ApiErrorKind } from '../../../shared/api/errors'
import { attempt, errorDetail, reasonCodes } from '../../../shared/api/http'
import { isUuid } from '../../../shared/api/ids'
import { isRecord, parseDate } from '../../auth/device'
import { PIN_LENGTH } from '../../auth/pin-keys'
import { MAX_EMAIL_LENGTH, validateEmail } from '../../auth/validation'

export const TEAM_PATH = '/api/v1/staff'
export const ROLES_PATH = '/api/v1/roles'
export const MAX_MEMBERS = 100
export const MAX_ROLES = 50
export const MAX_NAME_LENGTH = 80
const MAX_PERMISSIONS = 200
const PIN_DIGITS = new RegExp(`^[0-9]{${PIN_LENGTH}}$`)

export type Role = { id: string; key: string; name: string }

export type Member = {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
  hasPin: boolean
  pinLocked: boolean
  lastAccessAt: Date | null
}

/** Why the API, or the page's own check, refused a change. The page words each one with fixed copy. */
export type Refusal = 'invalid' | 'already_staff' | 'role_not_found' | 'last_owner' | 'weak_pin'

/** A call that did not do what it was asked. `refusal` and `reasons` are set when the API said why. */
export type Failed = { ok: false; error: ApiError; refusal?: Refusal; reasons?: string[] }
export type LoadOutcome = { ok: true; members: Member[]; roles: Role[] } | Failed
export type MemberOutcome = { ok: true; member: Member } | Failed
export type DoneOutcome = { ok: true } | Failed

export type NewMember = { name: string; email: string; roleId: string }
export type MemberChanges = { roleId?: string; active?: boolean }

const REFUSALS: readonly Refusal[] = ['already_staff', 'role_not_found', 'last_owner', 'weak_pin']

function failed(kind: ApiErrorKind): Failed {
  return { ok: false, error: new ApiError(kind) }
}

// A refusal has its own copy, so the error kind under it is not shown.
function refused(refusal: Refusal, reasons: string[] = []): Failed {
  return { ok: false, error: new ApiError('server'), refusal, reasons }
}

async function bodyOf(response: Response): Promise<unknown> {
  return response.json().catch(() => undefined)
}

// A refused call: a 400 is a bad request, a known code is its refusal, anything else is by status.
async function failureOf(response: Response): Promise<Failed> {
  if (response.status === 400) return refused('invalid')
  const body = await bodyOf(response)
  const code = errorDetail(body, 'code')
  const refusal = REFUSALS.find((known) => known === code)
  if (refusal) return refused(refusal, reasonCodes(body))
  return { ok: false, error: errorForStatus(response.status) }
}

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= MAX_NAME_LENGTH

// The rows of a list, or undefined when the list is not a list, or is over its cap, or a row is bad.
function rowsOf<T extends { id: string }>(
  body: unknown,
  key: string,
  max: number,
  read: (row: unknown) => T | undefined,
): T[] | undefined {
  const rows = isRecord(body) ? body[key] : undefined
  if (!Array.isArray(rows) || rows.length > max) return undefined
  const items: T[] = []
  for (const row of rows) {
    const item = read(row)
    if (item === undefined) return undefined
    items.push(item)
  }
  const distinct = new Set(items.map((item) => item.id))
  return distinct.size === items.length ? items : undefined
}

function toRole(value: unknown): Role | undefined {
  if (!isRecord(value)) return undefined
  const { id, key, name } = value
  if (typeof id !== 'string' || !isUuid(id)) return undefined
  if (typeof key !== 'string' || key === '') return undefined
  if (typeof name !== 'string' || name.trim() === '') return undefined
  return { id, key, name }
}

function toCatalogRole(value: unknown): Role | undefined {
  if (!isRecord(value)) return undefined
  const role = toRole(value)
  if (!role) return undefined
  const { is_system: system, permissions } = value
  if (typeof system !== 'boolean') return undefined
  const listed =
    Array.isArray(permissions) &&
    permissions.length <= MAX_PERMISSIONS &&
    permissions.every((item) => typeof item === 'string')
  return listed ? role : undefined
}

function toMember(value: unknown): Member | undefined {
  if (!isRecord(value)) return undefined
  const {
    id,
    display_name: name,
    email,
    role,
    is_active: active,
    has_pin: hasPin,
    pin_locked: pinLocked,
    last_access_at: lastAccess,
  } = value
  if (typeof id !== 'string' || !isUuid(id)) return undefined
  if (!isName(name) || typeof email !== 'string' || email.length > MAX_EMAIL_LENGTH)
    return undefined
  const roleOf = toRole(role)
  if (!roleOf) return undefined
  if (
    typeof active !== 'boolean' ||
    typeof hasPin !== 'boolean' ||
    typeof pinLocked !== 'boolean'
  ) {
    return undefined
  }
  const lastAccessAt = lastAccess === null ? null : parseDate(lastAccess)
  if (lastAccess !== null && lastAccessAt === null) return undefined
  return { id, name, email, role: roleOf, active, hasPin, pinLocked, lastAccessAt }
}

async function readBody(path: string): Promise<{ ok: true; body: unknown } | Failed> {
  const response = await attempt(path, { cache: 'no-store' })
  if (!(response instanceof Response)) return failed('network')
  if (!response.ok) return { ok: false, error: errorForStatus(response.status) }
  return { ok: true, body: await bodyOf(response) }
}

/** The people and the roles of the venue, read together. Either list refused, the whole load fails. */
export async function loadTeam(): Promise<LoadOutcome> {
  const [staff, roles] = await Promise.all([readBody(TEAM_PATH), readBody(ROLES_PATH)])
  if (!staff.ok) return staff
  if (!roles.ok) return roles
  const members = rowsOf(staff.body, 'staff', MAX_MEMBERS, toMember)
  const catalog = rowsOf(roles.body, 'roles', MAX_ROLES, toCatalogRole)
  if (!members || !catalog) return failed('contract')
  return { ok: true, members, roles: catalog }
}

function invitedOf(body: unknown): DoneOutcome {
  const record = isRecord(body) ? body : {}
  const { staff_id: staffId, expires_at: expires } = record
  const valid = typeof staffId === 'string' && isUuid(staffId) && parseDate(expires) !== null
  return valid ? { ok: true } : failed('contract')
}

/** Sends the invitation link to a new person. The link itself is mailed; the page never holds it. */
export async function inviteMember(person: NewMember): Promise<DoneOutcome> {
  const name = person.name.trim()
  const email = person.email.trim()
  if (!isName(name) || !validateEmail(person.email).ok || !isUuid(person.roleId)) {
    return refused('invalid')
  }
  const response = await attempt(TEAM_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ display_name: name, email, role_id: person.roleId }),
  })
  if (!(response instanceof Response)) return failed('network')
  if (response.status === 201) return invitedOf(await bodyOf(response))
  return failureOf(response)
}

function personPath(id: string): string {
  return `${TEAM_PATH}/${id}`
}

// The body of a change, or undefined when there is nothing valid to change.
function changeBody(changes: MemberChanges): Record<string, unknown> | undefined {
  const body: Record<string, unknown> = {}
  if (changes.roleId !== undefined) {
    if (!isUuid(changes.roleId)) return undefined
    body.role_id = changes.roleId
  }
  if (changes.active !== undefined) body.is_active = changes.active
  return Object.keys(body).length > 0 ? body : undefined
}

/** Changes a person's role or account. The answer is the person as the API now has them. */
export async function updateMember(id: string, changes: MemberChanges): Promise<MemberOutcome> {
  const body = changeBody(changes)
  if (!isUuid(id) || body === undefined) return refused('invalid')
  const response = await attempt(personPath(id), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!(response instanceof Response)) return failed('network')
  if (!response.ok) return failureOf(response)
  const member = toMember(await bodyOf(response))
  return member ? { ok: true, member } : failed('contract')
}

/** Sets a PIN for a person. The PIN is sent in the body only and is not kept here. */
export async function setMemberPin(id: string, pin: string): Promise<DoneOutcome> {
  if (!isUuid(id) || !PIN_DIGITS.test(pin)) return refused('invalid')
  const response = await attempt(`${personPath(id)}/pin`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  })
  if (!(response instanceof Response)) return failed('network')
  if (response.status === 204) return { ok: true }
  return failureOf(response)
}

/** Removes a person. A person the API no longer has counts as removed. */
export async function removeMember(id: string): Promise<DoneOutcome> {
  if (!isUuid(id)) return refused('invalid')
  const response = await attempt(personPath(id), { method: 'DELETE' })
  if (!(response instanceof Response)) return failed('network')
  if (response.status === 204 || response.status === 404) return { ok: true }
  return failureOf(response)
}
