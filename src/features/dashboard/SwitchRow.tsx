/** A setting with its explanation and the switch that turns it on or off. */
export function SwitchRow({
  title,
  help,
  on,
  disabled = false,
  onToggle,
}: {
  title: string
  help: string
  on: boolean
  disabled?: boolean
  onToggle: () => void
}) {
  return (
    <div className="flex min-h-13 items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="[font:var(--text-price)]">{title}</p>
        <p className="[font:var(--text-small)] text-ink-muted">{help}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        disabled={disabled}
        onClick={onToggle}
        className={`relative before:absolute before:-inset-2 before:content-[""] h-8 w-14 shrink-0 rounded-pill border-2 border-ink disabled:opacity-40 ${on ? 'bg-olive' : 'bg-paper'}`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-1 size-5 rounded-full ${on ? 'left-7 bg-paper' : 'left-1 bg-ink'}`}
        />
      </button>
    </div>
  )
}
