import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ThemeToggle } from '../theme/ThemeToggle'
import { LoginArtwork } from './LoginArtwork'
import { TEXT_ACTION } from './controls'
import { TOAST_EXIT_MS, TOAST_MS } from './sign-in-timing'
import { canAnimate } from './login-views-shared'
import { BrandBand } from './LoginIcons'

export function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <path d="M6 6 L18 18 M18 6 L6 18" />
    </svg>
  )
}

// A refusal is told in a toast over the page, never by swapping the view: the visitor
// stays on the form and can try again. It closes by itself, or with its button.
export function Toast({ message, onClosed }: { message: string; onClosed: () => void }) {
  const [leaving, setLeaving] = useState(false)
  const exitTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // It leaves with an animation, then is removed; without motion it is removed at once.
  const dismiss = () => {
    if (leaving) return
    if (!canAnimate()) {
      onClosed()
      return
    }
    setLeaving(true)
    exitTimer.current = setTimeout(onClosed, TOAST_EXIT_MS)
  }
  const autoDismiss = useEffectEvent(dismiss)

  useEffect(() => {
    const timer = setTimeout(autoDismiss, TOAST_MS)
    return () => {
      clearTimeout(timer)
      clearTimeout(exitTimer.current)
    }
  }, [])

  return (
    <div
      role="alert"
      data-toast
      data-leaving={leaving ? '' : undefined}
      className="fixed inset-x-4 bottom-4 mx-auto flex max-w-[var(--form-max-width)] items-start gap-3 border-[length:var(--line-hair)] border-vino bg-paper p-4 text-ink shadow-block [font:var(--text-body)]"
    >
      <p className="flex-1">{message}</p>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={dismiss}
        className={`${TEXT_ACTION} -m-2 shrink-0 p-2`}
      >
        <CloseIcon />
      </button>
    </div>
  )
}

// The shell every sign-in screen shares: the brand artwork beside the form column, with the
// theme toggle above the screen's own panel. The PIN screen uses it too.
export function AuthShell({
  hideToggle = false,
  children,
}: {
  hideToggle?: boolean
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-paper font-body text-ink xl:h-dvh xl:flex-row">
      {/* Compact layout (below xl): the artwork view on top, the form below it.
          From xl up they sit side by side, and the artwork column keeps the
          artwork's own frame (918.4109 x 900.4559) so the figures always fill it
          at their natural scale instead of leaving a gap on the right. */}
      <section className="flex h-[var(--artwork-view-height)] flex-row overflow-hidden xl:h-full xl:min-w-0 xl:flex-none">
        <BrandBand />
        <div className="relative min-h-0 flex-1 overflow-hidden [container-type:size] xl:aspect-[918.4109/900.4559] xl:h-full xl:min-w-0 xl:flex-none xl:max-w-[var(--artwork-column-max)]">
          <LoginArtwork />
        </div>
      </section>

      <section className="flex flex-1 flex-col justify-center gap-8 overflow-x-clip bg-paper-deep px-4 py-8 xl:py-10">
        <div className="mx-auto flex w-full max-w-[var(--form-max-width)] flex-col gap-6">
          <div className={hideToggle ? 'hidden' : 'flex flex-col'}>
            <ThemeToggle />
          </div>
          {children}
        </div>
      </section>
    </main>
  )
}
