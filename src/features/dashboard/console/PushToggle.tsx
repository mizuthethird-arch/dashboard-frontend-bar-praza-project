import { useEffect, useEffectEvent, useState } from 'react'
import {
  browserDeps,
  currentEnv,
  disablePush,
  enablePush,
  registerPush,
  supportOf,
  type PushDeps,
  type PushEnv,
} from './push'

const KEY = 'bp_push_staff'
const BUTTON = 'min-h-12 border-[length:var(--line-ui)] border-ink px-4 [font:var(--text-body)]'

/**
 * The console button for alerts on this device. It asks permission only on a tap and hides where push
 * cannot work. A device that has them on registers again when it opens, as the person's role may have changed.
 */
export function PushToggle({ deps, env }: { deps?: PushDeps; env?: PushEnv }) {
  const [id, setId] = useState(() => localStorage.getItem(KEY))
  const [message, setMessage] = useState('')
  const isReady = supportOf(env ?? currentEnv()) === 'ready'
  const [busy, setBusy] = useState(isReady && id !== null)

  function remember(next: string) {
    localStorage.setItem(KEY, next)
    setId(next)
  }

  const registerAgain = useEffectEvent(() =>
    isReady && id !== null ? registerPush(deps ?? browserDeps()) : null,
  )
  useEffect(() => {
    void registerAgain()?.then((outcome) => {
      if (outcome.ok) remember(outcome.id)
      setBusy(false)
    })
  }, [])

  if (!isReady) return null

  async function toggle() {
    setBusy(true)
    setMessage('')
    const real = deps ?? browserDeps()
    if (id !== null) {
      if (await disablePush(real, id)) {
        localStorage.removeItem(KEY)
        setId(null)
      } else {
        setMessage('No hemos podido desactivar los avisos. Inténtalo de nuevo.')
      }
    } else {
      const outcome = await enablePush(real)
      if (outcome.ok) {
        remember(outcome.id)
      } else {
        setMessage(
          outcome.reason === 'denied'
            ? 'Los avisos están bloqueados en el navegador de esta tablet.'
            : 'No hemos podido activar los avisos. Inténtalo de nuevo.',
        )
      }
    }
    setBusy(false)
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        aria-pressed={id !== null}
        onClick={() => void toggle()}
        className={`${BUTTON} ${id === null ? 'bg-naranja text-on-naranja' : 'bg-paper-deep'}`}
      >
        {id === null ? 'Activar avisos' : 'Avisos activados'}
      </button>
      {message !== '' && (
        <span role="alert" className="[font:var(--text-caption)] text-vino">
          {message}
        </span>
      )}
    </>
  )
}
