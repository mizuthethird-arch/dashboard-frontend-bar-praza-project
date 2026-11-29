import type { ReactNode } from 'react'

/** A word in a box: the state is always written out, never shown by colour alone. */
export function TeamTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block px-2 py-1 whitespace-nowrap border-[length:var(--line-hair)] border-ink [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
      {children}
    </span>
  )
}
