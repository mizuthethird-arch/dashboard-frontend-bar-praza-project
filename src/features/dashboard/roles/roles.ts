import { ApiError, errorForStatus, type ApiErrorKind } from '../../../shared/api/errors'
import { attempt, errorDetail } from '../../../shared/api/http'
import { isUuid } from '../../../shared/api/ids'
import { isRecord } from '../../auth/device'
import { rowsOf } from '../rows'
import { MAX_ROLES, ROLES_PATH } from '../team/team'

/** The most permission rows the page draws, and the most keys one save may send. */
export const MAX_PERMISSION_ROWS = 200
export const MAX_SAVED_PERMISSIONS = 100
const MAX_KEY_LENGTH = 64
const MAX_LABEL_LENGTH = 120

export type RoleEntry = {
  id: string
  key: string
  name: string
  system: boolean
  permissions: string[]
}

export type Permission = { key: string; label: string; group: string; ownerLocked: boolean }

/** The full list of permission keys one role is to hold after a save. */
export type RoleChange = { id: string; permissions: string[] }

/** Why the API, or the page's own check, refused a call. The page words each one with fixed copy. */
export type Refusal = 'invalid' | 'owner_locked' | 'role_not_found' | 'unknown_permission'

/** A call that did not do what it was asked. `refusal` is set when the API said why. */
export type Failed = { ok: false; error: ApiError; refusal?: Refusal }
export type LoadOutcome = { ok: true; roles: RoleEntry[]; permissions: Permission[] } | Failed
export type RoleOutcome = { ok: true; role: RoleEntry } | Failed

/** The roles saved before a failure, and the failure if one stopped the saves. */
export type SaveOutcome = { saved: RoleEntry[]; failure?: Failed }

const REFUSAL_CODES: Record<string, Refusal> = {
  owner_locked_permission: 'owner_locked',
  role_not_found: 'role_not_found',
  unknown_permission: 'unknown_permission',
}

function failed(kind: ApiErrorKind): Failed {
  return { ok: false, error: new ApiError(kind) }
}

// A refusal has its own copy, so the error kind under it is not shown.
function refused(refusal: Refusal): Failed {
  return { ok: false, error: new ApiError('server'), refusal }
}

async function bodyOf(response: Response): Promise<unknown> {
  return response.json().catch(() => undefined)
}

// A refused call: a 400 is a bad request, a known code is its refusal, anything else is by status.
async function failureOf(response: Response): Promise<Failed> {
  if (response.status === 400) return refused('invalid')
  const code = errorDetail(await bodyOf(response), 'code')
  if (typeof code === 'string' && Object.hasOwn(REFUSAL_CODES, code)) {
    return refused(REFUSAL_CODES[code])
  }
  return { ok: false, error: errorForStatus(response.status) }
}

const isPermissionKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= MAX_KEY_LENGTH

const isKeyList = (value: unknown, max: number): value is string[] =>
  Array.isArray(value) && value.length <= max && value.every(isPermissionKey)

function toRoleEntry(row: unknown): RoleEntry | undefined {
  if (!isRecord(row)) return undefined
  const { id, key, name, is_system: system, permissions } = row
  if (typeof id !== 'string' || !isUuid(id)) return undefined
  if (typeof key !== 'string' || key === '') return undefined
  if (typeof name !== 'string' || name.trim() === '') return undefined
  if (typeof system !== 'boolean') return undefined
  if (!isKeyList(permissions, MAX_PERMISSION_ROWS)) return undefined
  return { id, key, name, system, permissions }
}

function toPermission(row: unknown): Permission | undefined {
  if (!isRecord(row)) return undefined
  const { key, label, group, owner_locked: ownerLocked } = row
  if (!isPermissionKey(key)) return undefined
  if (typeof label !== 'string' || label.trim() === '' || label.length > MAX_LABEL_LENGTH) {
    return undefined
  }
  if (typeof group !== 'string' || group.trim() === '' || group.length > MAX_KEY_LENGTH) {
    return undefined
  }
  if (typeof ownerLocked !== 'boolean') return undefined
  return { key, label, group, ownerLocked }
}

/** The roles of the venue with their permissions, and the catalogue of every permission. */
export async function loadRoles(): Promise<LoadOutcome> {
  const response = await attempt(ROLES_PATH, { cache: 'no-store' })
  if (!(response instanceof Response)) return failed('network')
  if (!response.ok) return { ok: false, error: errorForStatus(response.status) }
  const body = await bodyOf(response)
  const roles = rowsOf(body, 'roles', MAX_ROLES, toRoleEntry, (role) => role.id)
  const permissions = rowsOf(
    body,
    'permissions',
    MAX_PERMISSION_ROWS,
    toPermission,
    (permission) => permission.key,
  )
  if (!roles || !permissions) return failed('contract')
  return { ok: true, roles, permissions }
}

/** Replaces the keys one role holds with this list. The API answers with the role as it now is. */
export async function saveRolePermissions(
  id: string,
  permissions: string[],
  confirmation: string,
): Promise<RoleOutcome> {
  if (!isUuid(id) || !isKeyList(permissions, MAX_SAVED_PERMISSIONS)) return refused('invalid')
  const response = await attempt(`${ROLES_PATH}/${id}/permissions`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Pin-Confirmation': confirmation },
    body: JSON.stringify({ permissions }),
  })
  if (!(response instanceof Response)) return failed('network')
  if (response.status !== 200) return failureOf(response)
  const role = toRoleEntry(await bodyOf(response))
  return role ? { ok: true, role } : failed('contract')
}

/** Saves the roles one after another, and stops at the first failure. */
export async function saveRoles(changes: RoleChange[], confirmation: string): Promise<SaveOutcome> {
  const saved: RoleEntry[] = []
  for (const change of changes) {
    const outcome = await saveRolePermissions(change.id, change.permissions, confirmation)
    if (!outcome.ok) return { saved, failure: outcome }
    saved.push(outcome.role)
  }
  return { saved }
}
