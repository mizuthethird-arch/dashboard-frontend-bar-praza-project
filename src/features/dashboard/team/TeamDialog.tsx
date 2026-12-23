import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { keepFocusInside } from '../focus-trap'

/**
 * A dialog over the page, or a drawer at its right edge. It takes the focus when it opens, Tab stays
 * inside it, and Escape closes it.
 */
export function TeamDialog({
  label,
  drawer = false,
  wide = false,
  onClose,
  children,
}: {
  label: string
  drawer?: boolean
  /** Room for a table: 560 px instead of 448. */
  wide?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const opener = document.activeElement
    panel.current?.focus()
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') onClose()
    else keepFocusInside(event)
  }

  const frame = drawer ? 'flex justify-end' : 'items-end justify-center p-4 sm:items-center'
  const width = wide ? 'max-w-[35rem]' : 'max-w-md'
  const panelClass = drawer
    ? `flex h-full w-full ${width} flex-col gap-5 overflow-y-auto border-l-[length:var(--line-hair)] border-ink bg-paper p-6 text-ink shadow-block`
    : `flex max-h-full w-full ${width} flex-col gap-4 overflow-y-auto border-[length:var(--line-hair)] border-ink bg-paper p-6 text-ink shadow-block`

  return (
    <div className={`fixed inset-0 z-[var(--z-dialog)] flex bg-band/60 ${frame}`}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={onKeyDown}
        className={`${panelClass} outline-none`}
      >
        {children}
      </div>
    </div>
  )
}

/** The close button of a dialog: an icon with its name, so it is read as Cerrar. */
export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Cerrar"
      onClick={onClick}
      className="flex size-11 shrink-0 items-center justify-center border-[length:var(--line-hair)] border-ink bg-paper"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  )
}

/** The top of a dialog: the section it belongs to, its title and the close button. */
export function DialogHead({
  caption,
  title,
  onClose,
}: {
  caption: string
  title: string
  onClose: () => void
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] text-ink-muted uppercase">
          {caption}
        </p>
        <h2 className="[font:var(--text-heading)]">{title}</h2>
      </div>
      <CloseButton onClick={onClose} />
    </div>
  )
}

/** The buttons at the bottom of a dialog. */
export function DialogFoot({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-end gap-3 border-t-2 border-ink pt-4">{children}</div>
  )
}
