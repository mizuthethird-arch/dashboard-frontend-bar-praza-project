import { useState } from 'react'
import { Navigate } from 'react-router'
import { AUDIT_ROUTE, LOGIN_ROUTE } from '../../auth/routes'
import { PendingApprovals } from '../approvals/PendingApprovals'
import { BlockFailure, Skeleton } from '../blocks'
import { SettingsSubnav } from '../SettingsSubnav'
import { loadTeam } from '../team/team'
import { CloseButton, TeamDialog } from '../team/TeamDialog'
import { useResource } from '../use-resource'
import { actionLabel, detailOf, sideOf, whenText } from './audit-format'
import { BarFrame } from './BarFrame'
import { loadAudit, type AuditEntry } from './venue'
import { phoneCards } from '../phone-cards'

const HEADINGS = ['Hora', 'Persona', 'Acción', 'Detalle'] as const

const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const INPUT = 'min-h-12 rounded-[4px] border-2 border-ink-muted bg-paper px-3 text-ink'

/** The names by staff id. Without them the log still shows, with a neutral name. */
async function loadNames(): Promise<Map<string, string>> {
  const team = await loadTeam()
  return new Map(team.ok ? team.members.map((member) => [member.id, member.name]) : [])
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('sv')

function ChangeDrawer({
  entry,
  who,
  onClose,
}: {
  entry: AuditEntry
  who: string
  onClose: () => void
}) {
  const title = actionLabel(entry.action)
  return (
    <TeamDialog drawer label={title} onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <h2 className="[font:var(--text-heading)]">{title}</h2>
        <CloseButton onClick={onClose} />
      </div>
      <p className="[font:var(--text-body)]">{`${who} · ${whenText(entry.created_at)}`}</p>
      {(['before', 'after'] as const).map((side) => (
        <section key={side} className="border-2 border-ink p-3">
          <h3 className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            {side === 'before' ? 'Antes' : 'Después'}
          </h3>
          <pre className="mt-2 text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">
            {sideOf(entry.data[side])}
          </pre>
        </section>
      ))}
    </TeamDialog>
  )
}

function Empty({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 border-2 border-dashed border-ink-muted px-6 py-10 text-center">
      <p className="[font:var(--text-heading)]">
        {filtered ? 'No hay cambios con estos filtros' : 'Todavía no hay cambios'}
      </p>
      <p className="[font:var(--text-small)] text-ink-muted">
        {filtered
          ? 'Prueba con otra fecha o quita el filtro de persona.'
          : 'Aquí aparecerá cada cambio en los datos y ajustes del bar.'}
      </p>
    </div>
  )
}

function Changes({
  entries,
  nameOf,
  onOpen,
}: {
  entries: AuditEntry[]
  nameOf: (id: string) => string
  onOpen: (entry: AuditEntry) => void
}) {
  return (
    <div
      role="region"
      aria-label="Cambios"
      tabIndex={0}
      className="shrink-0 overflow-x-auto border-2 border-ink"
    >
      <table {...phoneCards(HEADINGS)} className="w-full border-collapse [font:var(--text-small)]">
        <thead>
          <tr>
            {HEADINGS.map((heading) => (
              <th key={heading} scope="col" className={HEAD}>
                {heading}
              </th>
            ))}
            <th className={HEAD}>
              <span className="sr-only">Ver</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, index) => (
            <tr key={`${entry.request_id}-${index}`}>
              <td className={`${CELL} whitespace-nowrap`}>{whenText(entry.created_at)}</td>
              <td className={`${CELL} font-bold`}>{nameOf(entry.actor_id)}</td>
              <td className={CELL}>{actionLabel(entry.action)}</td>
              <td className={`${CELL} text-ink-muted`}>{detailOf(entry.data)}</td>
              <td className={`${CELL} text-right`}>
                <button
                  type="button"
                  onClick={() => onOpen(entry)}
                  className="min-h-11 border-2 border-ink px-3 whitespace-nowrap"
                >
                  Ver cambio
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** "Auditoría": who changed what in the bar, newest first. */
export function AuditPage() {
  const log = useResource(loadAudit)
  const names = useResource(loadNames)
  const [person, setPerson] = useState('')
  const [date, setDate] = useState('')
  const [open, setOpen] = useState<AuditEntry | null>(null)

  if (log.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  const nameOf = (id: string) => names.data?.get(id) ?? 'Persona del equipo'
  const actors = [...new Set(log.data?.map((entry) => entry.actor_id))]
  const shown = log.data?.filter(
    (entry) =>
      (person === '' || entry.actor_id === person) &&
      (date === '' || dayOf(entry.created_at) === date),
  )

  return (
    <BarFrame
      current={AUDIT_ROUTE}
      eyebrow="Personal · quién cambió qué"
      title="Auditoría"
      subnav={<SettingsSubnav current={AUDIT_ROUTE} />}
    >
      <PendingApprovals />
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-2 [font:var(--text-price)]">
          Persona
          <select value={person} onChange={(e) => setPerson(e.target.value)} className={INPUT}>
            <option value="">Todas</option>
            {actors.map((id) => (
              <option key={id} value={id}>
                {nameOf(id)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2 [font:var(--text-price)]">
          Fecha
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={INPUT}
          />
        </label>
      </div>

      {log.error ? (
        <BlockFailure
          error={log.error}
          forbidden="No tienes permiso para ver la auditoría."
          onRetry={log.reload}
        />
      ) : !shown ? (
        <div role="status" aria-label="Cargando">
          <Skeleton lines={7} />
        </div>
      ) : shown.length === 0 ? (
        <Empty filtered={actors.length > 0} />
      ) : (
        <Changes entries={shown} nameOf={nameOf} onOpen={setOpen} />
      )}

      {open && (
        <ChangeDrawer entry={open} who={nameOf(open.actor_id)} onClose={() => setOpen(null)} />
      )}
    </BarFrame>
  )
}
