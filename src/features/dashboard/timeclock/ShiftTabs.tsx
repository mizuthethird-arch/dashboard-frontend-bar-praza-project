import { ROTA_ROUTE, TIMECLOCK_ROUTE, TIPS_ROUTE } from '../../auth/routes'
import { TabLinks } from '../TabLinks'

const LINKS = [
  { label: 'Registro de jornada', href: TIMECLOCK_ROUTE },
  { label: 'Cuadrante', href: ROTA_ROUTE },
  { label: 'Propinas', href: TIPS_ROUTE },
] as const

/** The pages of Turnos y jornada. */
export function ShiftTabs({ current }: { current: string }) {
  return <TabLinks label="Turnos y jornada" links={LINKS} current={current} />
}
