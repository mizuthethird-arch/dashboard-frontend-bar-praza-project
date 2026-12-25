import { useId, useState } from 'react'
import { ACTION } from '../controls'
import { updateMember, type Failed, type Member, type MemberChanges, type Role } from './team'
import { assignableRoles, initialsOf, messageOf, pinLabel, statusLabel } from './team-format'
import { CloseButton, TeamDialog } from './TeamDialog'
import { TeamTag } from './TeamTag'

/** A person's ficha: the role and the account are changed here and saved together. */
export function MemberDrawer({
  member,
  roles,
  onClose,
  onSaved,
  onRemove,
  onResetPin,
  onSessionEnded,
}: {
  member: Member
  roles: Role[]
  onClose: () => void
  onSaved: (member: Member) => void
  onRemove: () => void
  onResetPin: () => void
  onSessionEnded: () => void
}) {
  const [roleId, setRoleId] = useState(member.role.id)
  const [active, setActive] = useState(member.active)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Failed | null>(null)
  const roleSelectId = useId()
  const changed = roleId !== member.role.id || active !== member.active

  const save = async () => {
    const changes: MemberChanges = {}
    if (roleId !== member.role.id) changes.roleId = roleId
    if (active !== member.active) changes.active = active
    setBusy(true)
    setFailure(null)
    const outcome = await updateMember(member.id, changes)
    setBusy(false)
    if (outcome.ok) onSaved(outcome.member)
    else if (outcome.error.kind === 'unauthorized') onSessionEnded()
    else setFailure(outcome)
  }

  return (
    <TeamDialog label={member.name} drawer onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] text-ink-muted uppercase">
            Ficha de personal
          </p>
          <h2 className="[font:var(--text-heading)]">{member.name}</h2>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border-[length:var(--line-hair)] border-ink bg-naranja [font:var(--text-price)] text-on-naranja"
        >
          {initialsOf(member.name)}
        </span>
        <span className="[font:var(--text-price)]">{member.email}</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <TeamTag>{member.role.name}</TeamTag>
        <TeamTag>{statusLabel(member)}</TeamTag>
        <TeamTag>{pinLabel(member)}</TeamTag>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={roleSelectId} className="[font:var(--text-price)]">
          Rol
        </label>
        <select
          id={roleSelectId}
          value={roleId}
          onChange={(event) => setRoleId(event.target.value)}
          className="min-h-12 border-[length:var(--line-hair)] border-ink bg-paper px-3 [font:var(--text-body)]"
        >
          {assignableRoles(roles, member.role.id).map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="[font:var(--text-price)]">Cuenta activa</span>
          <span className="[font:var(--text-small)] text-ink-muted">
            Desactivar cierra todas sus sesiones al momento.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="[font:var(--text-small)] text-ink-muted">
            {active ? 'Activado' : 'Desactivado'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={active}
            aria-label="Cuenta activa"
            onClick={() => setActive((value) => !value)}
            className={`relative inline-block before:absolute before:-inset-2 before:content-[""] h-[30px] w-[52px] shrink-0 rounded-full border-2 border-ink ${active ? 'bg-olive' : 'bg-paper-deep'}`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-[3px] size-5 rounded-full bg-ink ${active ? 'left-[25px]' : 'left-[3px]'}`}
            />
          </button>
        </div>
      </div>

      {failure && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {messageOf(failure)}
        </p>
      )}

      <div className="mt-auto flex flex-wrap justify-end gap-3 border-t-2 border-ink pt-4">
        <button
          type="button"
          onClick={onRemove}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-vino text-paper shadow-block`}
        >
          Eliminar del equipo
        </button>
        <button
          type="button"
          onClick={onResetPin}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper`}
        >
          Restablecer PIN
        </button>
        <button
          type="button"
          disabled={!changed || busy}
          onClick={() => void save()}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block disabled:opacity-40`}
        >
          Guardar cambios
        </button>
      </div>
    </TeamDialog>
  )
}
