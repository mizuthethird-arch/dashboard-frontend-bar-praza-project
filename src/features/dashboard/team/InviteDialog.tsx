import { useId, useState } from 'react'
import { ACTION } from '../controls'
import { inviteMember, type Failed, type Role } from './team'
import { assignableRoles, defaultRoleOf, emailMessage, messageOf, nameMessage } from './team-format'
import { CloseButton, TeamDialog } from './TeamDialog'

type Problems = { name: string | null; email: string | null }

/** Invites a person by email. The link is mailed to them, so the dialog only shows the outcome. */
export function InviteDialog({
  roles,
  onClose,
  onInvited,
  onSessionEnded,
}: {
  roles: Role[]
  onClose: () => void
  onInvited: (name: string, email: string) => void
  onSessionEnded: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [roleId, setRoleId] = useState(() => defaultRoleOf(roles)?.id ?? '')
  const [problems, setProblems] = useState<Problems>({ name: null, email: null })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Failed | null>(null)
  const nameId = useId()
  const emailId = useId()
  const roleSelectId = useId()

  const submit = async () => {
    const found = { name: nameMessage(name), email: emailMessage(email) }
    setProblems(found)
    if (found.name !== null || found.email !== null) return
    setBusy(true)
    setFailure(null)
    const outcome = await inviteMember({ name, email, roleId })
    setBusy(false)
    if (outcome.ok) onInvited(name.trim(), email.trim())
    else if (outcome.error.kind === 'unauthorized') onSessionEnded()
    else setFailure(outcome)
  }

  return (
    <TeamDialog label="Invitar persona" onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] text-ink-muted uppercase">
            Personal
          </p>
          <h2 className="[font:var(--text-heading)]">Invitar persona</h2>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <p className="[font:var(--text-small)] text-ink-muted">
        Le enviaremos un correo con un enlace de un solo uso válido 48 h. Al abrirlo crea su
        contraseña y su PIN.
      </p>

      <div className="flex flex-col gap-2">
        <label htmlFor={nameId} className="[font:var(--text-price)]">
          Nombre visible
        </label>
        <input
          id={nameId}
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-h-12 border-[length:var(--line-hair)] border-ink bg-paper px-3 [font:var(--text-body)]"
        />
        {problems.name && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            {problems.name}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={emailId} className="[font:var(--text-price)]">
          Correo
        </label>
        <input
          id={emailId}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="min-h-12 border-[length:var(--line-hair)] border-ink bg-paper px-3 [font:var(--text-body)]"
        />
        {problems.email && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            {problems.email}
          </p>
        )}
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
          {assignableRoles(roles).map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
      </div>

      {failure && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {messageOf(failure)}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper`}
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit()}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block disabled:opacity-40`}
        >
          Enviar invitación
        </button>
      </div>
    </TeamDialog>
  )
}
