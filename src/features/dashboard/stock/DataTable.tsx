import type { ReactNode } from 'react'
import { HEAD } from './parts'

/** A table that scrolls sideways inside its frame, named by its first heading. */
export function DataTable({ headings, children }: { headings: string[]; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={headings[0]}
      tabIndex={0}
      className="overflow-x-auto border-2 border-ink"
    >
      <table className="w-full min-w-[40rem] border-collapse [font:var(--text-small)]">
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
