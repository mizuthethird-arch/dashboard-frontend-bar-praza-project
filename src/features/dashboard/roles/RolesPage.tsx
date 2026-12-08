import { useContext, useRef, useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, ROLES_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { OwnerPinDialog } from '../bar/OwnerPinDialog'
import { ACTION } from '../controls'
import { NoticeToast } from '../NoticeToast'
import { SettingsSubnav } from '../SettingsSubnav'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { changesOf, grantedKeys, toggleKey, withoutDrafts, type Drafts } from './role-matrix'
import { type Failed, type RoleEntry, saveRoles } from './roles'
import { dirtyText, failureText, summaryText } from './roles-format'
import { RolesMatrix } from './RolesMatrix'
import { useRoles } from './use-roles'

/** The settings page where each role's permissions are listed and changed in one table. */
export function RolesPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const { listing, reload, replace } = useRoles()
  const [drafts, setDrafts] = useState<Drafts>({})
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<Failed | null>(null)
  const [notice, setNotice] = useState(false)
  const [sessionEnded, setSessionEnded] = useState(false)
  const [askingPin, setAskingPin] = useState(false)
  // A second press before the first save answers would send the same list again.
  const pending = useRef(false)

  const unauthorized = listing.status === 'failed' && listing.error.kind === 'unauthorized'
  if (sessionEnded || unauthorized) return <Navigate to={LOGIN_ROUTE} replace />

  const roles = listing.status === 'ready' ? listing.roles : []
  const changes = changesOf(roles, drafts)

  const toggle = (role: RoleEntry, key: string) =>
    setDrafts((previous) => ({
      ...previous,
      [role.id]: toggleKey(grantedKeys(role, previous), key),
    }))

  const discard = () => {
    if (pending.current || changes.length === 0) return
    setDrafts({})
    setFailure(null)
  }

  const askToSave = () => {
    if (!pending.current && changes.length > 0) setAskingPin(true)
  }

  const save = async (confirmation: string) => {
    setAskingPin(false)
    pending.current = true
    setSaving(true)
    setFailure(null)
    setNotice(false)
    const outcome = await saveRoles(changes, confirmation)
    pending.current = false
    setSaving(false)
    replace(outcome.saved)
    setDrafts((previous) =>
      withoutDrafts(
        previous,
        outcome.saved.map((role) => role.id),
      ),
    )
    if (outcome.failure?.error.kind === 'unauthorized') setSessionEnded(true)
    else if (outcome.failure) setFailure(outcome.failure)
    else setNotice(true)
  }

  const idle = changes.length === 0 || saving

  return (
    <StaffShell current={ROLES_ROUTE} me={me} compact={compact} needs="staff.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <SettingsSubnav current={ROLES_ROUTE} />

        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            {listing.status === 'ready'
              ? summaryText(listing.roles.length, listing.permissions.length)
              : 'Personal'}
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Roles y permisos
          </h1>
        </div>

        <p className="[font:var(--text-small)] text-ink-muted">
          Los permisos con candado son del propietario y no se pueden cambiar desde esta pantalla.
        </p>

        <RolesMatrix
          listing={listing}
          drafts={drafts}
          disabled={saving}
          onToggle={toggle}
          onRetry={reload}
        />

        {failure && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            {failureText(failure)}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-[length:var(--line-hair)] border-ink bg-band p-4 text-on-band shadow-block">
          <span className="[font:var(--text-price)]">{dirtyText(changes.length)}</span>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              aria-disabled={idle}
              onClick={discard}
              className={`${ACTION} border-[length:var(--line-hair)] border-paper aria-disabled:opacity-40`}
            >
              Descartar
            </button>
            <button
              type="button"
              aria-disabled={idle}
              onClick={askToSave}
              className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block aria-disabled:opacity-40`}
            >
              Guardar permisos
            </button>
          </div>
        </div>

        {notice && (
          <NoticeToast
            title="Permisos guardados"
            text="Se aplican en el próximo inicio de sesión o al renovar el token."
            onClose={() => setNotice(false)}
          />
        )}
      </main>

      {askingPin && (
        <OwnerPinDialog
          onConfirmed={(confirmation) => void save(confirmation)}
          onClose={() => setAskingPin(false)}
          onSessionEnded={() => setSessionEnded(true)}
        />
      )}
    </StaffShell>
  )
}
