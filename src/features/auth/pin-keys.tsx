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
