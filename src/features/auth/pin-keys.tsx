// Every key shows the same ring when the keyboard is on it.
export const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink'

// The keys are flat boxes with a hairline border, as drawn: no shadow, the figure in bold.
export const KEY_CLASS = `flex h-22 items-center justify-center border-[length:var(--line-hair)] border-ink bg-paper text-3xl font-semibold text-ink transition-colors enabled:hover:bg-ink enabled:hover:text-paper enabled:active:bg-ink enabled:active:text-paper ${FOCUS} disabled:cursor-not-allowed disabled:opacity-40`

/** The backspace is drawn as a bare icon, with no box around it. */
export function BackspaceIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M20 5H9l-7 7 7 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM18 9l-6 6M12 9l6 6" />
    </svg>
  )
}

export const PIN_LENGTH = 4

const PIN_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back']

/** The boxes that show how many digits are typed. The digits themselves are never drawn. */
export function PinBoxes({
  filled,
  invalid,
  busy,
}: {
  filled: number
  invalid: boolean
  busy: boolean
}) {
  return (
    <div role="group" aria-label="PIN" aria-busy={busy} className="flex justify-center gap-3">
      {Array.from({ length: PIN_LENGTH }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={`flex size-16 items-center justify-center border-[length:var(--line-hair)] bg-paper ${invalid ? 'border-vino' : 'border-ink'}`}
        >
          {index < filled ? <span className="size-3 rounded-full bg-ink" /> : null}
        </span>
      ))}
    </div>
  )
}

/** The keypad: digits, a gap and Borrar. Each press reports its key; a disabled keypad reports nothing. */
export function PinKeypad({
  disabled,
  onKey,
}: {
  disabled: boolean
  onKey: (key: string) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {PIN_KEYS.map((key, index) => {
        if (key === '') return <span key={`gap-${index}`} aria-hidden="true" />
        if (key === 'back') {
          return (
            <button
              key={key}
              type="button"
              aria-label="Borrar"
              disabled={disabled}
              onClick={() => onKey('back')}
              className="flex h-22 items-center justify-center text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <BackspaceIcon />
            </button>
          )
        }
        return (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => onKey(key)}
            className={KEY_CLASS}
          >
            {key}
          </button>
        )
      })}
    </div>
  )
}
