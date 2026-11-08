// The waiting spinner every sign-in screen shares: a muted track, an ink arc and the orange
// marker. It turns with the rotation utility, which reduced motion shortens to nothing.
export function SpinnerIcon({ className = 'size-12' }: { className?: string }) {
  return (
    <svg
      data-spinner
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`${className} animate-spin`}
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="9" className="stroke-ink-muted/30" />
      <path d="M12 3 A9 9 0 0 1 21 12" className="stroke-ink" />
      <rect x="10.5" y="1.5" width="3" height="3" stroke="none" className="fill-naranja" />
    </svg>
  )
}
