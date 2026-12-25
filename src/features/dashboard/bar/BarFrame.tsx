import { useContext, type ReactNode } from 'react'
import { BAR_ORDERS_ROUTE, BAR_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { StaffShell } from '../StaffShell'
import { TabLinks } from '../TabLinks'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'

const TABS = [
  { label: 'Datos del bar', href: BAR_ROUTE },
  { label: 'Pedidos, pagos y demo', href: BAR_ORDERS_ROUTE },
] as const

/** The frame of the bar settings pages: heading, tabs or subnav. Needs settings.manage. */
export function BarFrame({
  current,
  eyebrow,
  title,
  subnav,
  children,
}: {
  current: string
  eyebrow: string
  title: string
  /** Replaces the bar tabs, for a page that belongs to another section. */
  subnav?: ReactNode
  children: ReactNode
}) {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())

  return (
    <StaffShell current={current} me={me} compact={compact} needs="settings.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        {subnav ?? <TabLinks label="Ajustes del bar" links={TABS} current={current} />}
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            {eyebrow}
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            {title}
          </h1>
        </div>
        {children}
      </main>
    </StaffShell>
  )
}
