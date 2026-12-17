import { SpinnerIcon } from './SpinnerIcon'
import { type HeadingRef } from './login-views-shared'

export function LockIcon() {
  return (
    <svg
      data-lock
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-20 overflow-visible"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="5" y="11" width="14" height="10" />
      <path data-lock-shackle d="M8 11 V8 A4 4 0 0 1 16 8 V11" />
      <circle cx="12" cy="15" r="1.4" stroke="none" className="fill-naranja" />
      <path d="M12 16.4 V18" />
    </svg>
  )
}

export function LockView({ headingRef }: { headingRef: HeadingRef }) {
  return (
    <div className="flex flex-col items-center gap-4 text-ink">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        Iniciando sesión
      </h1>
      <LockIcon />
    </div>
  )
}

export function LoadingView({ headingRef }: { headingRef: HeadingRef }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4 text-ink">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        Iniciando sesión
      </h1>
      <SpinnerIcon />
      <p className="text-ink-muted [font:var(--text-body)]">Entrando...</p>
    </div>
  )
}

// The six digits of the code, in boxes like the PIN. Each box takes one digit and moves on to
// the next; Backspace goes back; a pasted code fills the boxes. The sixth digit sends the code
// at once, and the button sends whatever is complete. While a code is being checked the boxes
// and the button are off, so it is sent once. The parent remounts it (through key) after a
// wrong code or a new link, which empties the boxes; with `retry` the first box takes focus.
