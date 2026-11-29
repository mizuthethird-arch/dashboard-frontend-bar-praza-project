import { useEffect, useState } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { loadDevices, type Device } from './devices'

/** The list as the page draws it. `at` is when the answer came, the reference for "hace N min". */
export type Listing =
  | { status: 'loading' }
  | { status: 'ready'; devices: Device[]; at: Date }
  | { status: 'failed'; error: ApiError }

/**
 * The venue's devices. A reload asks again; an answer that comes after a newer request has started
 * is ignored, so the list never goes back to an older answer.
 */
export function useDevices(): {
  listing: Listing
  reload: () => void
  forget: (id: string) => void
} {
  const [listing, setListing] = useState<Listing>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true
    void loadDevices().then((outcome) => {
      if (!current) return
      setListing(
        outcome.ok
          ? { status: 'ready', devices: outcome.devices, at: new Date() }
          : { status: 'failed', error: outcome.error },
      )
    })
    return () => {
      current = false
    }
  }, [version])

  // A device the API has just disconnected leaves the list at once; the reload then confirms it.
  const forget = (id: string) =>
    setListing((previous) =>
      previous.status === 'ready'
        ? { ...previous, devices: previous.devices.filter((device) => device.id !== id) }
        : previous,
    )

  return { listing, reload: () => setVersion((value) => value + 1), forget }
}
