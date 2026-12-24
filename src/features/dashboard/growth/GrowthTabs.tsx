import { GIFT_CARDS_ROUTE, PROMOS_ROUTE } from '../../auth/routes'
import { TabLinks } from '../TabLinks'

const LINKS = [
  { label: 'Códigos promo', href: PROMOS_ROUTE },
  { label: 'Tarjetas regalo', href: GIFT_CARDS_ROUTE },
] as const

/** The pages of Crecimiento. */
export function GrowthTabs({ current }: { current: string }) {
  return <TabLinks label="Crecimiento" links={LINKS} current={current} />
}
