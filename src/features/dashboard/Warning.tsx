import type { ReactNode } from 'react'

/** The outline of a triangle with an exclamation mark, on a 24 px grid. */
export const WARNING_PATH =
  'M10.3 4 2.3 18a2 2 0 0 0 1.7 3h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.4 0M12 9v4M12 17h.01'

/** Something to look at before going on. */
export function Warning({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="flex items-center gap-3 border-2 border-ink bg-naranja/25 p-3 [font:var(--text-small)] font-bold"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
        className="size-6 shrink-0"
      >
        <path d={WARNING_PATH} />
      </svg>
      <span>{children}</span>
    </p>
  )
}
