import { BlockFailure, Skeleton } from '../blocks'
import { cellOf, groupsOf, type Cell, type Drafts } from './role-matrix'
import type { Permission, RoleEntry } from './roles'
import { groupLabel, permissionLabel } from './roles-format'
import type { RolesListing } from './use-roles'

const HEAD =
  'px-3 py-2 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] whitespace-nowrap text-ink-muted uppercase'

/**
 * The permissions of each role as a table: a row per permission, grouped, a column per role. Owner-
 * locked permissions are words, not boxes. A failed or loading list says so in its place.
 */
export function RolesMatrix({
  listing,
  drafts,
  disabled,
  onToggle,
  onRetry,
}: {
  listing: RolesListing
  drafts: Drafts
  disabled: boolean
  onToggle: (role: RoleEntry, key: string) => void
  onRetry: () => void
}) {
  if (listing.status === 'loading') {
    return (
      <div
        className="flex flex-col gap-3 border-[length:var(--line-hair)] border-ink bg-paper p-4"
        role="status"
        aria-busy="true"
      >
        <span className="[font:var(--text-small)] text-ink-muted">Cargando roles…</span>
        <Skeleton lines={6} />
      </div>
    )
  }
  if (listing.status === 'failed') {
    return (
      <BlockFailure
        error={listing.error}
        forbidden="No tienes permiso para ver los roles."
        onRetry={onRetry}
      />
    )
  }
  if (listing.roles.length === 0) {
    return <p className="[font:var(--text-body)]">Todavía no hay roles.</p>
  }
  return (
    <div className="overflow-x-auto border-[length:var(--line-hair)] border-ink bg-paper">
      <table className="w-full min-w-max border-collapse text-left [font:var(--text-body)]">
        <thead>
          <tr>
            <th scope="col" className={HEAD}>
              Permiso
            </th>
            {listing.roles.map((role) => (
              <th key={role.id} scope="col" className={HEAD}>
                <span className="block">{role.name}</span>
                {!role.system && <span className="block normal-case">personalizado</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupsOf(listing.permissions).map((group) => (
            <GroupRows
              key={group.name}
              name={group.name}
              span={listing.roles.length + 1}
              permissions={group.permissions}
              roles={listing.roles}
              drafts={drafts}
              disabled={disabled}
              onToggle={onToggle}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function GroupRows({
  name,
  span,
  permissions,
  roles,
  drafts,
  disabled,
  onToggle,
}: {
  name: string
  span: number
  permissions: Permission[]
  roles: RoleEntry[]
  drafts: Drafts
  disabled: boolean
  onToggle: (role: RoleEntry, key: string) => void
}) {
  return (
    <>
      <tr>
        <td
          colSpan={span}
          className="bg-paper-deep px-3 py-2 [font:var(--text-caption)] tracking-[var(--caption-tracking)] text-ink-muted uppercase"
        >
          {groupLabel(name)}
        </td>
      </tr>
      {permissions.map((permission) => (
        <tr key={permission.key} className="border-b border-ink">
          <th scope="row" className="px-3 py-3 text-left">
            <span className="block [font:var(--text-price)]">{permissionLabel(permission)}</span>
            <span className="block [font:var(--text-small)] text-ink-muted">{permission.key}</span>
          </th>
          {roles.map((role) => (
            <CellView
              key={role.id}
              cell={cellOf(role, permission, drafts)}
              label={`${permissionLabel(permission)} · ${role.name}`}
              disabled={disabled}
              onChange={() => onToggle(role, permission.key)}
            />
          ))}
        </tr>
      ))}
    </>
  )
}

function CellView({
  cell,
  label,
  disabled,
  onChange,
}: {
  cell: Cell
  label: string
  disabled: boolean
  onChange: () => void
}) {
  if (cell.kind === 'locked') {
    return (
      <td className="py-3 text-center">
        <span className="inline-flex items-center justify-center gap-1.5 text-ink-muted [font:var(--text-small)]">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          {cell.label}
        </span>
      </td>
    )
  }
  return (
    <td className={`py-3 text-center ${cell.changed ? 'bg-naranja/30' : ''}`}>
      <input
        type="checkbox"
        aria-label={label}
        checked={cell.checked}
        disabled={disabled}
        onChange={onChange}
        className="size-[22px] accent-ink"
      />
    </td>
  )
}
