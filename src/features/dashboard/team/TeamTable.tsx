import type { ApiError } from '../../../shared/api/errors'
import { ACTION } from '../controls'
import type { Member } from './team'
import { initialsOf, lastAccessText, pinLabel, statusLabel } from './team-format'
import type { TeamListing } from './use-team'
import { TeamTag } from './TeamTag'
import { phoneCards } from '../phone-cards'

const COLUMNS = ['Persona', 'Rol', 'Último acceso', 'PIN', 'Estado'] as const

/** The people as a table, or the words for loading, an empty team, a failed list or no match. */
export function TeamTable({
  listing,
  visible,
  onRetry,
  onOpen,
  onResetPin,
  onInvite,
}: {
  listing: TeamListing
  visible: Member[]
  onRetry: () => void
  onOpen: (member: Member) => void
  onResetPin: (member: Member) => void
  onInvite: () => void
}) {
  if (listing.status === 'loading') return <LoadingRows />
  if (listing.status === 'failed') return <FailureBox error={listing.error} onRetry={onRetry} />
  if (listing.members.length === 0) return <EmptyTeam onInvite={onInvite} />
  if (visible.length === 0) {
    return <p className="[font:var(--text-body)]">Ninguna persona coincide con la búsqueda.</p>
  }

  return (
    <div className="overflow-x-auto border-[length:var(--line-hair)] border-ink bg-paper">
      <table {...phoneCards(COLUMNS)} className="w-full text-left [font:var(--text-body)]">
        <thead>
          <tr className="border-b-2 border-ink bg-paper-deep">
            {COLUMNS.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-3 py-2 text-left whitespace-nowrap text-ink-muted [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase"
              >
                {column}
              </th>
            ))}
            <th scope="col" className="sr-only">
              Acciones
            </th>
          </tr>
        </thead>
        <tbody>
          {visible.map((member) => (
            <MemberRow
              key={member.id}
              member={member}
              now={listing.at}
              onOpen={onOpen}
              onResetPin={onResetPin}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MemberRow({
  member,
  now,
  onOpen,
  onResetPin,
}: {
  member: Member
  now: Date
  onOpen: (member: Member) => void
  onResetPin: (member: Member) => void
}) {
  return (
    <tr className="border-b border-ink">
      <th scope="row" className="px-3 py-3 text-left">
        <span className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full border-[length:var(--line-hair)] border-ink bg-naranja [font:var(--text-price)] text-on-naranja"
          >
            {initialsOf(member.name)}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="[font:var(--text-price)]">{member.name}</span>
            <span className="[font:var(--text-small)] break-all text-ink-muted">
              {member.email}
            </span>
          </span>
        </span>
      </th>
      <td className="px-3 py-3">
        <TeamTag>{member.role.name}</TeamTag>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-ink-muted">
        {lastAccessText(member.lastAccessAt, now)}
      </td>
      <td className="px-3 py-3">
        <TeamTag>{pinLabel(member)}</TeamTag>
      </td>
      <td className="px-3 py-3">
        <TeamTag>{statusLabel(member)}</TeamTag>
      </td>
      <td className="px-3 py-3">
        <span className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpen(member)}
            className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper px-4 py-2 whitespace-nowrap shadow-block`}
          >
            Ver ficha
          </button>
          <button
            type="button"
            aria-label={`Restablecer PIN de ${member.name}`}
            onClick={() => onResetPin(member)}
            className="flex size-11 items-center justify-center border-[length:var(--line-hair)] border-ink bg-paper"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="8" cy="15" r="4" />
              <path d="M10.85 12.15 19 4M18 5l3 3M15 8l3 3" />
            </svg>
          </button>
        </span>
      </td>
    </tr>
  )
}

// The placeholder rows while the list is on its way: the same height, no jump.
function LoadingRows() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex flex-col border-[length:var(--line-hair)] border-ink bg-paper"
    >
      <p className="border-b-2 border-ink p-3 [font:var(--text-small)] text-ink-muted">
        Cargando equipo…
      </p>
      <div className="flex flex-col gap-3 p-3 motion-safe:animate-pulse" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className="block h-8 bg-paper-deep" />
        ))}
      </div>
    </div>
  )
}

function EmptyTeam({ onInvite }: { onInvite: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 border-2 border-dashed border-ink-muted px-6 py-10 text-center">
      <p className="[font:var(--text-subheading)]">Todavía no hay nadie en el equipo</p>
      <p className="max-w-md [font:var(--text-small)] text-ink-muted">
        Invita a tu equipo por correo. Cada persona recibe un enlace de 48 h para crear su
        contraseña y su PIN de 4 cifras.
      </p>
      <button
        type="button"
        onClick={onInvite}
        className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block`}
      >
        Invitar persona
      </button>
    </div>
  )
}

// A refused list says it is not theirs to see and offers no retry; any other failure can be asked again.
function FailureBox({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  if (error.kind === 'forbidden') {
    return (
      <p
        role="alert"
        className="border-2 border-vino bg-paper p-6 [font:var(--text-price)] text-vino"
      >
        No tienes permiso para ver el equipo.
      </p>
    )
  }
  return (
    <div role="alert" className="flex flex-col items-start gap-3 border-2 border-vino bg-paper p-6">
      <p className="[font:var(--text-subheading)] text-vino">No se pudo cargar el equipo</p>
      <p className="[font:var(--text-small)]">
        {error.kind === 'rate-limited'
          ? error.message
          : 'El servicio de identidad no responde. Tus cambios no se han perdido; vuelve a intentarlo en unos segundos.'}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper shadow-block`}
      >
        Reintentar
      </button>
    </div>
  )
}
