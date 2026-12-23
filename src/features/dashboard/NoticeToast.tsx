/** A short confirmation over the page. It stays until the visitor closes it. */
export function NoticeToast({
  title,
  text,
  onClose,
}: {
  title: string
  text: string
  onClose: () => void
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-6 bottom-6 z-[var(--z-raised)] flex max-w-sm items-start gap-3 border-[length:var(--line-hair)] border-ink bg-band p-4 text-on-band shadow-block"
    >
      <div className="flex flex-col gap-1">
        <span className="[font:var(--text-price)]">{title}</span>
        <span className="[font:var(--text-small)]">{text}</span>
      </div>
      <button type="button" aria-label="Cerrar aviso" onClick={onClose} className="shrink-0 px-2">
        ×
      </button>
    </div>
  )
}
