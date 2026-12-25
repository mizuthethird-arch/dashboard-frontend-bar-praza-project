import type { ReactNode } from 'react'
import { phoneCards } from './phone-cards'

export const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'

/** A table of the panel. It scrolls on its own when the screen is narrower than it. An empty heading names no column. */
export function Table({
  label,
  headings,
  children,
}: {
  label: string
  headings: readonly string[]
  children: ReactNode
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="relative shrink-0 overflow-x-auto border-2 border-ink"
    >
      <table
        {...phoneCards(headings)}
        aria-label={label}
        className="w-full border-collapse [font:var(--text-small)]"
      >
        <thead>
          <tr>
            {headings.map((heading, index) => (
              <th key={index} scope="col" className={HEAD}>
                {heading || <span className="sr-only">Acciones</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
