import { useId } from 'react'
import type { Role } from './team'
import { ALL, type MemberFilter } from './team-format'

const FIELD =
  'min-h-12 border-[length:var(--line-hair)] border-ink bg-paper px-3 [font:var(--text-body)]'

/** The search and the two choices above the table: by role, and by account state. */
export function TeamToolbar({
  roles,
  filter,
  onChange,
}: {
  roles: Role[]
  filter: MemberFilter
  onChange: (filter: MemberFilter) => void
}) {
  const searchId = useId()
  const roleId = useId()
  const statusId = useId()

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-2">
        <label htmlFor={searchId} className="[font:var(--text-price)]">
          Buscar
        </label>
        <input
          id={searchId}
          type="text"
          value={filter.query}
          placeholder="Nombre o correo"
          onChange={(event) => onChange({ ...filter, query: event.target.value })}
          className={FIELD}
        />
      </div>
      <div className="flex flex-[0_1_220px] flex-col gap-2">
        <label htmlFor={roleId} className="[font:var(--text-price)]">
          Rol
        </label>
        <select
          id={roleId}
          value={filter.roleId}
          onChange={(event) => onChange({ ...filter, roleId: event.target.value })}
          className={FIELD}
        >
          <option value={ALL}>Todos</option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-[0_1_220px] flex-col gap-2">
        <label htmlFor={statusId} className="[font:var(--text-price)]">
          Estado
        </label>
        <select
          id={statusId}
          value={filter.status}
          onChange={(event) =>
            onChange({ ...filter, status: event.target.value as MemberFilter['status'] })
          }
          className={FIELD}
        >
          <option value={ALL}>Todos</option>
          <option value="active">Activos</option>
          <option value="inactive">Desactivados</option>
        </select>
      </div>
    </div>
  )
}
