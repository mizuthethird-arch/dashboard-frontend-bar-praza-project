import { useEffect, useState } from 'react'

type InstallEvent = Event & { prompt: () => Promise<void> }

function isInstalled() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** Tells the tablet how to install the console as an app. Shown only in a browser tab, never in the installed app. */
export function InstallHint() {
  const [visible, setVisible] = useState(() => !isInstalled())
  const [install, setInstall] = useState<InstallEvent | null>(null)

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setInstall(event as InstallEvent)
    }
    const onInstalled = () => setVisible(false)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (!visible) return null

  return (
    <p
      role="status"
      className="flex flex-wrap items-center gap-3 bg-paper-deep px-4 py-3 [font:var(--text-body)]"
    >
      <span>Instala la consola en la tablet: menú del navegador, Añadir a pantalla de inicio.</span>
      {install && (
        <button
          type="button"
          onClick={() => void install.prompt()}
          className="min-h-12 border-[length:var(--line-ui)] border-ink bg-naranja px-4 text-on-naranja"
        >
          Instalar
        </button>
      )}
      <button
        type="button"
        onClick={() => setVisible(false)}
        className="min-h-12 border-[length:var(--line-ui)] border-ink px-4"
      >
        Ahora no
      </button>
    </p>
  )
}
