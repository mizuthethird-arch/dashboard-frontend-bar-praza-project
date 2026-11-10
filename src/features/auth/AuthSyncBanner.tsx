import { useSyncExternalStore } from 'react'
import { heldMove, releaseHeld, subscribeHeld } from './auth-sync'
import { PRIMARY_BUTTON } from './controls'

/**
 * Shown when another tab signed in or out while this one holds unsaved input. The move waits
 * until the visitor continues, so nothing typed here is lost.
 */
export function AuthSyncBanner() {
  const held = useSyncExternalStore(subscribeHeld, heldMove, () => null)
  if (!held) return null

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 mx-auto flex max-w-md flex-col gap-4 border-[length:var(--line-hair)] border-ink bg-paper p-4 text-ink shadow-block [font:var(--text-small)]"
    >
      <p>Sesión iniciada en otra pestaña.</p>
      <button type="button" className={PRIMARY_BUTTON} onClick={() => releaseHeld()?.()}>
        Continuar
      </button>
    </div>
  )
}
