/** One figure of a page with its name, and a note under it. */
export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <section
      aria-label={label}
      className="flex min-w-0 flex-col gap-2 border-[length:var(--line-hair)] border-ink bg-paper-deep p-4 shadow-block"
    >
      <h2 className="[font:var(--text-small)] text-ink-muted">{label}</h2>
      <p className="[font:var(--text-display-m)] tabular-nums">{value}</p>
      {note && <p className="[font:var(--text-small)] text-ink-muted">{note}</p>}
    </section>
  )
}
