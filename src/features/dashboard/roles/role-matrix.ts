import type { Permission, RoleChange, RoleEntry } from './roles'

/** The role whose owner-locked permissions the API keeps. */
const OWNER_ROLE_KEY = 'owner'

/** The keys a role is to hold, by role id, for the roles the visitor has changed on the page. */
export type Drafts = Readonly<Record<string, string[]>>

/** A matrix cell: a checkbox that can change, or a fixed word for a permission nobody may change here. */
export type Cell =
  { kind: 'toggle'; checked: boolean; changed: boolean } | { kind: 'locked'; label: string }

export type PermissionGroup = { name: string; permissions: Permission[] }

/** The keys a role holds on the page: its draft once the visitor changed it, else the saved keys. */
export function grantedKeys(role: RoleEntry, drafts: Drafts): string[] {
  return drafts[role.id] ?? role.permissions
}

/** The same keys with one key added when it is missing, and removed when it is there. */
export function toggleKey(keys: readonly string[], key: string): string[] {
  return keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key]
}

function sameKeys(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((key) => second.includes(key))
}

/** The roles whose draft holds other keys than the saved ones. */
export function changedRoles(roles: readonly RoleEntry[], drafts: Drafts): RoleEntry[] {
  return roles.filter((role) => {
    const draft = drafts[role.id]
    return draft !== undefined && !sameKeys(draft, role.permissions)
  })
}

/** The full key list of each changed role, ready to save. */
export function changesOf(roles: readonly RoleEntry[], drafts: Drafts): RoleChange[] {
  return changedRoles(roles, drafts).map((role) => ({ id: role.id, permissions: drafts[role.id] }))
}

/** The drafts without the roles that were just saved. */
export function withoutDrafts(drafts: Drafts, ids: readonly string[]): Drafts {
  return Object.fromEntries(Object.entries(drafts).filter(([id]) => !ids.includes(id)))
}

/** What a role's cell for a permission shows. An owner-locked permission is never a checkbox. */
export function cellOf(role: RoleEntry, permission: Permission, drafts: Drafts): Cell {
  if (permission.ownerLocked) {
    return { kind: 'locked', label: role.key === OWNER_ROLE_KEY ? 'Siempre' : 'Solo propietario' }
  }
  const checked = grantedKeys(role, drafts).includes(permission.key)
  const changed = checked !== role.permissions.includes(permission.key)
  return { kind: 'toggle', checked, changed }
}

/** The permissions in rows of their group, the groups in the order they first appear. */
export function groupsOf(permissions: readonly Permission[]): PermissionGroup[] {
  const groups: PermissionGroup[] = []
  for (const permission of permissions) {
    const group = groups.find((item) => item.name === permission.group)
    if (group) group.permissions.push(permission)
    else groups.push({ name: permission.group, permissions: [permission] })
  }
  return groups
}
