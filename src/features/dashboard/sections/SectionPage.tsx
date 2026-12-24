import { useContext, type ReactNode } from 'react'
import { DashboardServices } from '../api/services'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'

/** A sidebar section inside the dashboard frame: the tabs of its pages, the caption, the page title and its blocks. */
export function SectionPage({
  route,
  needs,
  caption,
  title,
  tabs,
  action,
  children,
}: {
  route: string
  needs?: string | readonly string[]
  caption: string
  title: string
  /** The other pages of the section, over the title. */
  tabs?: ReactNode
  /** The main button of the page, beside its title. */
  action?: ReactNode
  children: ReactNode
}) {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  return (
    <StaffShell current={route} me={me} compact={compact} needs={needs}>
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        {tabs}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
              {caption}
            </p>
            <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
              {title}
            </h1>
          </div>
          {action}
        </div>
        {children}
      </main>
    </StaffShell>
  )
}
