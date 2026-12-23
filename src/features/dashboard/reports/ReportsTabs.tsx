import { Link } from 'react-router'
import {
  REPORTS_CLOSE_ROUTE,
  REPORTS_FORECAST_ROUTE,
  REPORTS_MARGINS_ROUTE,
  REPORTS_ROUTE,
} from '../../auth/routes'
import { useFlags } from '../use-flags'

const TAB = 'inline-flex min-h-11 items-center border-2 px-4 font-semibold'

/** The pages of Informes: sales, day close with the exports, margins and the prep list. */
export function ReportsTabs({ current }: { current: string }) {
  const isOn = useFlags()
  const tabs = [
    { href: REPORTS_ROUTE, label: 'Ventas' },
    { href: REPORTS_CLOSE_ROUTE, label: 'Cierre y exportaciones' },
    ...(isOn('procurement.margins') ? [{ href: REPORTS_MARGINS_ROUTE, label: 'Márgenes' }] : []),
    ...(isOn('intel.forecast') ? [{ href: REPORTS_FORECAST_ROUTE, label: 'Previsión' }] : []),
  ]
  return (
    <nav aria-label="Informes" className="flex flex-wrap border-b-2 border-ink">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          to={tab.href}
          aria-current={tab.href === current ? 'page' : undefined}
          className={`${TAB} ${
            tab.href === current
              ? 'border-ink border-b-0 bg-paper-deep text-ink'
              : 'border-transparent text-ink-muted'
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  )
}
