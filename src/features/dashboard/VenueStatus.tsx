import { useRef, useState } from 'react'
import { PRIMARY_BUTTON } from '../auth/controls'
import { ACTION } from './controls'
import { BlockFailure, Skeleton } from './blocks'
import { PauseDialog } from './PauseDialog'
import type { Duration, VenueStatus as Status } from './api/contracts'
import type { ApiError, DashboardApi } from './api/client'
import { untilLabel } from './format'

/**
 * The open or paused badge, in the look of the button beside it. Its smaller text gets more padding,
 * so both come out at the same height.
 */
export function VenueBadge({
  status,
  error,
  full = false,
  onRetry,
}: {
  status: Status | undefined
  error: ApiError | undefined
  full?: boolean
  onRetry: () => void
}) {
  if (!status && error) {
    return (
      <BlockFailure
        error={error}
        forbidden="No tienes permiso para ver el estado de los pedidos."
        onRetry={onRetry}
      />
    )
  }
  if (!status) return <Skeleton lines={1} />
  const paused = status.paused
  const label = paused
    ? `PEDIDOS PAUSADOS · ${untilLabel(status.pause?.until ?? null)}`
    : 'PEDIDOS ABIERTOS'
  return (
    <span
      className={`${full ? 'flex' : 'inline-flex'} min-h-[var(--control-min-height)] items-center justify-center border-[length:var(--line-hair)] border-ink px-4 py-4 shadow-block [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${
        paused ? 'bg-vino text-paper' : 'bg-olive text-paper'
      }`}
    >
      {label}
    </span>
  )
}

/**
 * The pause or resume button, and while it is open the choice of how long to pause. The button is disabled
 * while a call is in flight; focus goes back to it when the dialog closes.
 */
export function PauseControl({
  api,
  paused,
  full = false,
  onStatus,
  onToast,
}: {
  api: DashboardApi
  paused: boolean
  full?: boolean
  onStatus: (next: Status) => void
  onToast: (message: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  const settle = () => setBusy(false)

  const choose = (duration: Duration) => {
    setBusy(true)
    setFailed(false)
    api
      .pause(duration)
      .then((next) => {
        onStatus(next)
        setOpen(false)
        trigger.current?.focus()
      })
      .catch(() => setFailed(true))
      .finally(settle)
  }

  const resume = () => {
    setBusy(true)
    api
      .resume()
      .then(onStatus)
      .catch(() => onToast('No se pudo reanudar los pedidos. Inténtalo de nuevo.'))
      .finally(settle)
  }

  const close = () => {
    setOpen(false)
    setFailed(false)
    trigger.current?.focus()
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        disabled={busy}
        onClick={() => (paused ? resume() : setOpen(true))}
        className={
          full
            ? `${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`
            : `${ACTION} border-[length:var(--line-hair)] border-ink bg-paper shadow-block disabled:pointer-events-none disabled:opacity-40`
        }
      >
        {paused ? 'Reanudar pedidos' : 'Pausar pedidos'}
      </button>
      {open && <PauseDialog busy={busy} failed={failed} onChoose={choose} onClose={close} />}
    </>
  )
}
