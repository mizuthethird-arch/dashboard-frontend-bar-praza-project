import { GUESTS_ROUTE, RESERVATIONS_ROUTE, TABLES_ROUTE } from '../../auth/routes'
import { PageTabs } from '../PageTabs'

const TABS = [
  { label: 'Reservas', href: RESERVATIONS_ROUTE },
  { label: 'Mesas y QR', href: TABLES_ROUTE },
  { label: 'Eventos y lista de espera', href: GUESTS_ROUTE },
]

/** The pages of Reservas y mesas that the visitor may open. */
export function ReservationTabs({ current }: { current: string }) {
  return <PageTabs label="Reservas y mesas" tabs={TABS} current={current} />
}
