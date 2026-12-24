import { PRINTERS_ROUTE } from '../../auth/routes'
import { SectionPage } from '../sections/SectionPage'
import { PrintersCard } from './PrintersCard'
import { StationsCard } from './StationsCard'

/** "Estaciones e impresoras": where each dish is prepared and where its ticket is printed. */
export function PrintersPage() {
  return (
    <SectionPage
      route={PRINTERS_ROUTE}
      needs="hardware.manage"
      caption="Hardware · dónde se prepara y se imprime cada comanda"
      title="Estaciones e impresoras"
    >
      <PrintersCard />
      <StationsCard />
    </SectionPage>
  )
}
