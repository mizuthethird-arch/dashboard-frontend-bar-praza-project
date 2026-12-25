import { Block, BlockFailure, Skeleton } from '../blocks'
import { deviceName, kindLabel, lastSignalText } from './device-format'
import type { Device } from './devices'
import type { Listing } from './use-devices'
import { phoneCards } from '../phone-cards'

const COLUMNS = ['Nombre', 'Uso', 'Estado', 'Última señal', 'Acción'] as const

/** The venue's devices as a table, or the words for loading, an empty list or a failed list. */
export function DevicesTable({
  listing,
  onRetry,
  onRevoke,
}: {
  listing: Listing
  onRetry: () => void
  onRevoke: (device: Device) => void
}) {
  return (
    <Block
      id="dispositivos-vinculados"
      title="Dispositivos vinculados"
      busy={listing.status === 'loading'}
      className="min-w-0"
    >
      {listing.status === 'failed' && (
        <BlockFailure
          error={listing.error}
          forbidden="No tienes permiso para ver los dispositivos."
          onRetry={onRetry}
        />
      )}
      {listing.status === 'loading' && <Skeleton lines={3} />}
      {listing.status === 'ready' && listing.devices.length === 0 && (
        <p className="[font:var(--text-body)]">Todavía no hay dispositivos vinculados.</p>
      )}
      {listing.status === 'ready' && listing.devices.length > 0 && (
        <div className="overflow-x-auto">
          <table {...phoneCards(COLUMNS)} className="w-full text-left [font:var(--text-body)]">
            <thead>
              <tr>
                {COLUMNS.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="pr-3 pb-2 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] whitespace-nowrap text-ink-muted uppercase"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {listing.devices.map((device) => (
                <DeviceRow key={device.id} device={device} now={listing.at} onRevoke={onRevoke} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Block>
  )
}

function DeviceRow({
  device,
  now,
  onRevoke,
}: {
  device: Device
  now: Date
  onRevoke: (device: Device) => void
}) {
  const name = deviceName(device.name)
  return (
    <tr className="border-b border-ink">
      <th scope="row" className="py-3 pr-3 text-left [font:var(--text-price)]">
        {name}
      </th>
      <td className="py-3 pr-3">{kindLabel(device.kind)}</td>
      <td className="py-3 pr-3">
        <StatusTag device={device} />
      </td>
      <td className="py-3 pr-3 text-ink-muted">{lastSignalText(device.lastSeenAt, now)}</td>
      <td className="py-3">
        {!device.revoked && (
          <button
            type="button"
            aria-label={`Desconectar ${name}`}
            onClick={() => onRevoke(device)}
            className="border-[length:var(--line-hair)] border-ink bg-paper px-4 py-2 [font:var(--text-price)] shadow-block"
          >
            Desconectar
          </button>
        )}
      </td>
    </tr>
  )
}

// The state is a word and a border, never the colour alone.
function StatusTag({ device }: { device: Device }) {
  const { label, className } = statusOf(device)
  return (
    <span
      className={`inline-block border-[length:var(--line-hair)] border-ink px-2 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${className}`}
    >
      {label}
    </span>
  )
}

function statusOf(device: Device): { label: string; className: string } {
  if (device.revoked) return { label: 'Desconectado', className: 'text-ink-muted' }
  if (device.online) return { label: 'En línea', className: 'bg-olive text-paper' }
  return { label: 'Sin conexión', className: 'text-ink' }
}
