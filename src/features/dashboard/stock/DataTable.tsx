import type { ReactNode } from 'react'
import { HEAD } from './parts'
import { phoneCards } from '../phone-cards'

/** A table that scrolls sideways inside its frame, named by its first heading. */
export function DataTable({
  headings,
  fits = false,
  children,
}: {
  headings: string[]
  /** For a short table in a dialog or half a page: it takes the width there is instead of scrolling. */
  fits?: boolean
  children: ReactNode
}) {
  return (
    <div
      role="region"
      aria-label={headings[0]}
      tabIndex={0}
      className="overflow-x-auto border-2 border-ink"
    >
      <table
        {...(fits ? {} : phoneCards(headings))}
        className={`w-full border-collapse [font:var(--text-small)] ${fits ? '[&_:is(td,th)]:px-2 sm:[&_:is(td,th)]:px-3' : 'min-w-[40rem]'}`}
      >
        <thead>
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className={HEAD}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
