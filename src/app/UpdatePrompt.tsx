import { useEffect, useState } from 'react'
import { isDialogOpen, registerServiceWorker } from './sw-register'

type Register = (onUpdateReady: (reload: () => void) => void) => void

/** The toast that offers a new version of the app. The reload happens only on Recargar. */
export function UpdatePrompt({ register = registerServiceWorker }: { register?: Register }) {
  const [reload, setReload] = useState<(() => void) | null>(null)

  useEffect(() => {
    register((next) => setReload(() => next))
  }, [register])

  if (!reload) return null

  const onReload = () => {
    if (isDialogOpen()) return
    reload()
  }

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 mx-auto flex max-w-[var(--form-max-width)] items-center justify-between gap-3 border-[length:var(--line-hair)] border-ink bg-paper p-4 text-ink shadow-block [font:var(--text-body)]"
    >
      <span>Nueva versión disponible</span>
      <button
        type="button"
        onClick={onReload}
        className="border-[length:var(--line-hair)] border-ink bg-paper-deep px-3 py-2 [font:var(--text-price)]"
      >
        Recargar
      </button>
    </div>
  )
}
