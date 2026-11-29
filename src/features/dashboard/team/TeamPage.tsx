import { useContext, useRef, useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, TEAM_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { StaffShell } from '../StaffShell'
import { SettingsSubnav } from '../SettingsSubnav'
import { useCompactLayout } from '../use-compact'
import { useResource } from '../use-resource'
import { InviteDialog } from './InviteDialog'
import { MemberDrawer } from './MemberDrawer'
import { PinDialog } from './PinDialog'
import { RemoveMemberDialog } from './RemoveMemberDialog'
import { TeamTable } from './TeamTable'
import { TeamToolbar } from './TeamToolbar'
import { ALL, filterMembers, firstNameOf, summaryText, type MemberFilter } from './team-format'
import { useTeam } from './use-team'

// The one dialog open at a time. A person's ficha, PIN and removal name the person by id.
type Dialog =
  { kind: 'none' } | { kind: 'invite' } | { kind: 'detail' | 'pin' | 'remove'; id: string }

// A short confirmation after an answer the person does not need to read again.
type Notice = { kind: 'invited'; name: string; email: string } | { kind: 'pinok'; name: string }

/** The settings page where the venue's people are listed, invited and changed. */
export function TeamPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useResource(() => api.me())
  const { listing, reload, replace, forget } = useTeam()
  const [filter, setFilter] = useState<MemberFilter>({ query: '', roleId: ALL, status: 'all' })
  const [dialog, setDialog] = useState<Dialog>({ kind: 'none' })
  const [notice, setNotice] = useState<Notice | null>(null)
  const [sessionEnded, setSessionEnded] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  const unauthorized = listing.status === 'failed' && listing.error.kind === 'unauthorized'
  if (sessionEnded || unauthorized) return <Navigate to={LOGIN_ROUTE} replace />

  const members = listing.status === 'ready' ? listing.members : []
  const roles = listing.status === 'ready' ? listing.roles : []
  const visible = filterMembers(members, filter)
  const locked = members.find((member) => member.pinLocked)
  const person =
    dialog.kind === 'none' || dialog.kind === 'invite'
      ? undefined
      : members.find((member) => member.id === dialog.id)

  const close = () => {
    setDialog({ kind: 'none' })
    heading.current?.focus()
  }
  const endSession = () => setSessionEnded(true)

  return (
    <StaffShell current={TEAM_ROUTE} me={me} compact={compact}>
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <SettingsSubnav current={TEAM_ROUTE} />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
              {listing.status === 'ready' ? summaryText(listing.members) : 'Personal'}
            </p>
            <h1
              ref={heading}
              tabIndex={-1}
              className="[font:var(--text-display-m)] uppercase outline-none xl:[font:var(--text-display-l)]"
            >
              Equipo
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setDialog({ kind: 'invite' })}
            className="flex min-h-11 items-center justify-center gap-3 border-[length:var(--line-hair)] border-ink bg-naranja px-6 py-3 [font:var(--text-price)] text-on-naranja shadow-block"
          >
            Invitar persona
          </button>
        </div>

        <TeamToolbar roles={roles} filter={filter} onChange={setFilter} />

        {locked && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-[length:var(--line-hair)] border-ink bg-paper-deep p-4 [font:var(--text-price)]"
          >
            <span>{`${locked.name} tiene el PIN bloqueado tras intentos fallidos.`}</span>
            <button
              type="button"
              onClick={() => setDialog({ kind: 'pin', id: locked.id })}
              className="border-[length:var(--line-hair)] border-ink bg-paper px-4 py-2 shadow-block"
            >
              Restablecer PIN
            </button>
          </div>
        )}

        <TeamTable
          listing={listing}
          visible={visible}
          onRetry={reload}
          onOpen={(member) => setDialog({ kind: 'detail', id: member.id })}
          onResetPin={(member) => setDialog({ kind: 'pin', id: member.id })}
          onInvite={() => setDialog({ kind: 'invite' })}
        />

        {notice && <NoticeToast notice={notice} onClose={() => setNotice(null)} />}
      </main>

      {dialog.kind === 'invite' && (
        <InviteDialog
          roles={roles}
          onClose={close}
          onInvited={(name, email) => {
            setNotice({ kind: 'invited', name: firstNameOf(name), email })
            close()
            reload()
          }}
          onSessionEnded={endSession}
        />
      )}
      {dialog.kind === 'detail' && person && (
        <MemberDrawer
          member={person}
          roles={roles}
          onClose={close}
          onSaved={(saved) => {
            replace(saved)
            close()
          }}
          onRemove={() => setDialog({ kind: 'remove', id: person.id })}
          onResetPin={() => setDialog({ kind: 'pin', id: person.id })}
          onSessionEnded={endSession}
        />
      )}
      {dialog.kind === 'pin' && person && (
        <PinDialog
          member={person}
          onClose={close}
          onDone={(firstName) => {
            setNotice({ kind: 'pinok', name: firstName })
            close()
            reload()
          }}
          onSessionEnded={endSession}
        />
      )}
      {dialog.kind === 'remove' && person && (
        <RemoveMemberDialog
          member={person}
          onClose={close}
          onRemoved={() => {
            forget(person.id)
            close()
            reload()
          }}
          onSessionEnded={endSession}
        />
      )}
    </StaffShell>
  )
}

function NoticeToast({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const title = notice.kind === 'invited' ? 'Invitación enviada' : 'PIN restablecido'
  const text =
    notice.kind === 'invited'
      ? `${notice.name} recibirá el enlace en ${notice.email}.`
      : `${notice.name} ya puede entrar con su nuevo PIN.`
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-6 right-6 z-[var(--z-raised)] flex max-w-sm items-start gap-3 border-[length:var(--line-hair)] border-ink bg-band p-4 text-on-band shadow-block"
    >
      <div className="flex flex-col gap-1">
        <span className="[font:var(--text-price)]">{title}</span>
        <span className="[font:var(--text-small)]">{text}</span>
      </div>
      <button type="button" aria-label="Cerrar aviso" onClick={onClose} className="shrink-0 px-2">
        ×
      </button>
    </div>
  )
}
