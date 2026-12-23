import { PROMOS_ROUTE, REVIEWS_ROUTE } from '../../auth/routes'
import { TabLinks } from '../TabLinks'

const LINKS = [
  { label: 'Códigos promo', href: PROMOS_ROUTE },
  { label: 'Opiniones', href: REVIEWS_ROUTE },
] as const

/** The pages of Crecimiento. */
export function GrowthTabs({ current }: { current: string }) {
  return <TabLinks label="Crecimiento" links={LINKS} current={current} />
}
