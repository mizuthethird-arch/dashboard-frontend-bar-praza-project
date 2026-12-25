/** The tables that call the waiter or ask for the bill, until someone attends them. */
export function TableCalls({
  calls,
  onAttended,
}: {
  calls: string[]
  onAttended: (call: string) => void
}) {
  if (calls.length === 0) return null
  return (
    <div role="alert" className="flex flex-col gap-2 bg-naranja px-4 py-3 text-on-naranja">
      {calls.map((call) => (
        <div key={call} className="flex flex-wrap items-center justify-between gap-3">
          <span className="[font:var(--text-body)] font-bold">{call}</span>
          <button
            type="button"
            aria-label={`Atendido: ${call}`}
            onClick={() => onAttended(call)}
            className="min-h-12 border-[length:var(--line-ui)] border-ink bg-paper px-4 text-ink"
          >
            Atendido
          </button>
        </div>
      ))}
    </div>
  )
}
