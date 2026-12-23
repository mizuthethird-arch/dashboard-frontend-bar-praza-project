import { REPORTS_CLOSE_ROUTE, REPORTS_ROUTE } from '../../auth/routes'
import { PageTabs } from '../PageTabs'

const TABS = [
  { href: REPORTS_ROUTE, label: 'Ventas' },
  { href: REPORTS_CLOSE_ROUTE, label: 'Cierre y exportaciones' },
]

/** The pages of Informes: sales, and day close with the exports. */
export function ReportsTabs({ current }: { current: string }) {
  return <PageTabs label="Informes" tabs={TABS} current={current} />
}
