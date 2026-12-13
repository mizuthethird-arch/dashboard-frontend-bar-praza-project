/** The segmented tabs of the bill dialogs: one choice at a time, never only by color. */
export function Tabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex flex-wrap border-[length:var(--line-ui)] border-ink"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-12 flex-1 px-4 [font:var(--text-body)] ${
            option.value === value ? 'bg-ink text-paper' : 'bg-paper text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
