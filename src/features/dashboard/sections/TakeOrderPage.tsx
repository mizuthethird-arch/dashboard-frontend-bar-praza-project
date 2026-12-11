import { TAKE_ORDER_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { SectionPage } from './SectionPage'

/** Tomar pedido: the floor's phone screen, empty until staff order taking sends open tickets. */
export function TakeOrderPage() {
  return (
    <SectionPage
      route={TAKE_ORDER_ROUTE}
      needs="orders.take"
      caption="Salón · móvil"
      title="Tomar pedido"
    >
      <Block id="comandas-abiertas" title="Comandas abiertas">
        <p className="[font:var(--text-body)]">No hay comandas abiertas.</p>
      </Block>
    </SectionPage>
  )
}
