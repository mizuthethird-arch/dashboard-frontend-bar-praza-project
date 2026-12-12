import { STOCK_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { SectionPage } from './SectionPage'

/** Stock: the inventory section, empty until the inventory service sends items. */
export function StockPage() {
  return (
    <SectionPage
      route={STOCK_ROUTE}
      needs={['stock.adjust', 'stock.manage']}
      caption="Carta y almacén · stock"
      title="Stock"
    >
      <Block id="stock-inventario" title="Inventario">
        <p className="[font:var(--text-body)]">Aún no hay artículos en el inventario.</p>
      </Block>
    </SectionPage>
  )
}
