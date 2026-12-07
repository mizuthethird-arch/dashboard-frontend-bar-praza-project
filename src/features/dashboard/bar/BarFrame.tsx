import { useContext, type ReactNode } from 'react'
import { BAR_ORDERS_ROUTE, BAR_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { StaffShell } from '../StaffShell'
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
        {subnav}
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            {eyebrow}
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            {title}
          </h1>
        </div>
        {!subnav && (
          <nav aria-label="Ajustes del bar" className="flex flex-wrap border-b-2 border-ink">
            {TABS.map((tab) => (
              <a
                key={tab.href}
                href={tab.href}
                aria-current={tab.href === current ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center border-2 border-b-0 px-4 [font:var(--text-price)] ${tab.href === current ? '-mb-0.5 border-ink bg-paper-deep text-ink' : 'border-transparent text-ink-muted'}`}
              >
                {tab.label}
              </a>
            ))}
          </nav>
        )}
        {children}
      </main>
    </StaffShell>
  )
}
