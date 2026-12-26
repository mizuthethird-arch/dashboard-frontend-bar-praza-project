import { Link } from 'react-router'
import { HOURS_ROUTE } from '../auth/routes'
import type { Hours, Settings } from './api/contracts'
import type { ApiError } from './api/client'
import { Block, BlockFailure, Skeleton } from './blocks'
import { ACTION } from './controls'

/**
 * The ordering hours by day group, and the least time a dish takes to prepare. Each part loads and
 * fails on its own: the hours show even when the preparation time cannot be read.
 */
export function HoursCard({
  hours,
  hoursError,
  settings,
  settingsError,
  onRetryHours,
  onRetrySettings,
}: {
  hours: Hours | undefined
  hoursError: ApiError | undefined
  settings: Settings | undefined
  settingsError: ApiError | undefined
  onRetryHours: () => void
  onRetrySettings: () => void
}) {
  return (
    <Block
      id="horario"
      title="Horario de pedidos"
      busy={(hours === undefined && !hoursError) || (settings === undefined && !settingsError)}
    >
      {hours === undefined && hoursError && (
        <BlockFailure
          error={hoursError}
          forbidden="No tienes permiso para ver el horario."
          onRetry={onRetryHours}
        />
      )}
      {hours === undefined && !hoursError && <Skeleton lines={4} />}
      {hours && hours.groups.length === 0 && (
        <p className="[font:var(--text-body)]">No hay horario publicado</p>
      )}
      {hours && hours.groups.length > 0 && (
        <dl className="flex flex-col gap-2 [font:var(--text-body)]">
          {hours.groups.map((group) => (
            <div key={group.label} className="flex justify-between gap-4">
              <dt>{group.label}</dt>
              <dd className="[font:var(--text-price)]">{group.text}</dd>
            </div>
          ))}
        </dl>
      )}
      {settings === undefined && !settingsError && <Skeleton lines={1} />}
      {settings && (
        <div className="flex justify-between gap-4 border-t border-ink pt-4 [font:var(--text-body)]">
          <span>Tiempo mínimo de preparación</span>
          <span className="whitespace-nowrap [font:var(--text-price)]">{`${settings.minPrepMinutes} minutos`}</span>
        </div>
      )}
      {!settings && settingsError && (
        <BlockFailure
          error={settingsError}
          forbidden="No tienes permiso para ver el tiempo de preparación."
          onRetry={onRetrySettings}
        />
      )}
      <Link
        to={HOURS_ROUTE}
        className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-paper shadow-block`}
      >
        Editar horario
      </Link>
    </Block>
  )
}
