import { useContext, useState } from 'react'
import { PURCHASES_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { SectionPage } from '../sections/SectionPage'
import { useFlags } from '../use-flags'
import { useResource } from '../use-resource'
import { InvoicesTab } from './InvoicesTab'
import { OrdersTab } from './OrdersTab'
import { PricesTab } from './PricesTab'

const TABS = [
  { key: 'orders', label: 'Pedidos', flag: 'procurement.purchase_orders', managersOnly: false },
  { key: 'prices', label: 'Precios', flag: 'procurement.margins', managersOnly: true },
  { key: 'invoices', label: 'Facturas', flag: 'procurement.supplier_invoices', managersOnly: true },
]

/** "Compras": the orders to the suppliers, what each item costs, and the supplier invoices. */
export function PurchasesPage() {
  const { api } = useContext(DashboardServices)
  const me = useResource(() => api.me())
  const isOn = useFlags()
  const [chosen, setChosen] = useState('orders')
  const canManage = me.data?.permissions.includes('procurement.manage') ?? false
  const tabs = TABS.filter((tab) => isOn(tab.flag) && (canManage || !tab.managersOnly))
  const current = (tabs.find((tab) => tab.key === chosen) ?? tabs[0])?.key

  return (
    <SectionPage
      route={PURCHASES_ROUTE}
      needs={['procurement.manage', 'stock.adjust']}
      caption="Carta y almacén · proveedores"
      title="Compras"
    >
      <div role="tablist" aria-label="Secciones de compras" className="flex border-b-2 border-ink">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={tab.key === current}
            onClick={() => setChosen(tab.key)}
            className={`inline-flex min-h-11 items-center border-2 border-b-0 px-4 [font:var(--text-price)] ${tab.key === current ? '-mb-0.5 border-ink bg-paper-deep text-ink' : 'border-transparent text-ink-muted'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {me.data && current === 'orders' && <OrdersTab canManage={canManage} />}
      {current === 'prices' && <PricesTab />}
      {current === 'invoices' && <InvoicesTab />}
      {!current && <p>Las compras están desactivadas.</p>}
    </SectionPage>
  )
}
