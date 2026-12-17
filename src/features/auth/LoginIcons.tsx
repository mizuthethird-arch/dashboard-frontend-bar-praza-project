import { WORDMARK_LETTERS } from './login-views-shared'

export function BrandBand() {
  return (
    <div
      role="img"
      aria-label="Bar Praza"
      className="flex w-[var(--band-width-mobile)] shrink-0 flex-col items-center justify-center gap-[var(--wordmark-label-gap)] bg-band px-0 py-6 xl:w-[var(--band-width)]"
    >
      <div
        aria-hidden="true"
        className="flex flex-col gap-[var(--wordmark-gap-mobile)] text-naranja [font-family:var(--typeface-display)] text-[length:var(--wordmark-letter-size-mobile)] leading-none xl:gap-[var(--wordmark-gap)] xl:text-[length:var(--wordmark-letter-size)]"
      >
        {WORDMARK_LETTERS.map((letter, index) => (
          <span key={index}>{letter}</span>
        ))}
      </div>
      <span
        aria-hidden="true"
        className="tracking-[var(--wordmark-tracking)] text-on-band [font:var(--text-band-label-mobile)] xl:text-[length:var(--wordmark-label-size)] xl:leading-none"
      >
        BAR
      </span>
    </div>
  )
}

export function MailIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="14" />
      <path d="M3 6 L12 13 L21 6" />
    </svg>
  )
}

export function PinIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="5" y="11" width="14" height="10" />
      <path d="M8 11 V8 A4 4 0 0 1 16 8 V11" />
    </svg>
  )
}

export function EyeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12 C5 6.5 8.5 4.5 12 4.5 C15.5 4.5 19 6.5 22 12 C19 17.5 15.5 19.5 12 19.5 C8.5 19.5 5 17.5 2 12 Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

export function EyeOffIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12 C5 6.5 8.5 4.5 12 4.5 C15.5 4.5 19 6.5 22 12 C19 17.5 15.5 19.5 12 19.5 C8.5 19.5 5 17.5 2 12 Z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M4 4 L20 20" />
    </svg>
  )
}

export function ArrowLeftIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 12H4 M10 6l-6 6 6 6" />
    </svg>
  )
}
