import { useContext, useRef, useState } from 'react'
import { Navigate } from 'react-router'
import type { ApiError } from '../../../shared/api/errors'
import { LOGIN_ROUTE, DEVICES_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { OwnerPinDialog } from '../bar/OwnerPinDialog'
import { SettingsSubnav } from '../SettingsSubnav'
import { ACTION } from '../controls'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { DevicesTable } from './DevicesTable'
import { deviceName } from './device-format'
import { revokeDevice, type Device } from './devices'
import { PairingCard } from './PairingCard'
import { RevokeDialog } from './RevokeDialog'
import { useDevices } from './use-devices'

/** The settings page where the venue's tablets and phones are listed, disconnected and paired. */
export function DevicesPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const { listing, reload, forget } = useDevices()
  const nameField = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [revoking, setRevoking] = useState<Device | null>(null)
  const [revokeBusy, setRevokeBusy] = useState(false)
  const [revokeError, setRevokeError] = useState<ApiError | null>(null)
  const [sessionEnded, setSessionEnded] = useState(false)
  const [askingPin, setAskingPin] = useState(false)

  const askRevoke = (device: Device) => {
    setRevokeError(null)
    setRevoking(device)
  }

  const closeRevoke = () => {
    setRevoking(null)
    heading.current?.focus()
  }

  const confirmRevoke = async (device: Device, confirmation: string) => {
    setAskingPin(false)
    setRevokeBusy(true)
    const outcome = await revokeDevice(device.id, confirmation)
    setRevokeBusy(false)
    if (outcome.ok) {
      closeRevoke()
      forget(device.id)
      reload()
    } else if (outcome.error.kind === 'unauthorized') {
      setSessionEnded(true)
    } else {
      setRevokeError(outcome.error)
    }
  }

  const unauthorized = listing.status === 'failed' && listing.error.kind === 'unauthorized'
  if (sessionEnded || unauthorized) return <Navigate to={LOGIN_ROUTE} replace />

  return (
    <StaffShell current={DEVICES_ROUTE} me={me} compact={compact} needs="devices.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <SettingsSubnav current={DEVICES_ROUTE} />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
              Personal y ajustes
            </p>
            <h1
              ref={heading}
              tabIndex={-1}
              className="[font:var(--text-display-m)] uppercase outline-none xl:[font:var(--text-display-l)]"
            >
              Dispositivos
            </h1>
          </div>
          <button
            type="button"
            onClick={() => nameField.current?.focus()}
            className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block`}
          >
            Vincular tablet
          </button>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_var(--side-column)]">
          <DevicesTable listing={listing} onRetry={reload} onRevoke={askRevoke} />
          <PairingCard nameRef={nameField} onSessionEnded={() => setSessionEnded(true)} />
        </div>
      </main>

      {revoking && (
        <RevokeDialog
          name={deviceName(revoking.name)}
          busy={revokeBusy}
          error={revokeError}
          onConfirm={() => setAskingPin(true)}
          onClose={closeRevoke}
        />
      )}
      {revoking && askingPin && (
        <OwnerPinDialog
          onConfirmed={(confirmation) => void confirmRevoke(revoking, confirmation)}
          onClose={() => setAskingPin(false)}
          onSessionEnded={() => setSessionEnded(true)}
        />
      )}
    </StaffShell>
  )
}
