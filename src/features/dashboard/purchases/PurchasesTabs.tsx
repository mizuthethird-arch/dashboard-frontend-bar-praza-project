import {
  PURCHASES_INVOICES_ROUTE,
  PURCHASES_PRICES_ROUTE,
  PURCHASES_ROUTE,
  REPORTS_MARGINS_ROUTE,
} from '../../auth/routes'
import { PageTabs } from '../PageTabs'
import { useFlags } from '../use-flags'

const TABS = [
  { href: PURCHASES_ROUTE, label: 'Pedidos a proveedores', flag: 'procurement.purchase_orders' },
  {
    href: PURCHASES_INVOICES_ROUTE,
    label: 'Facturas de proveedor',
    flag: 'procurement.supplier_invoices',
  },
  { href: REPORTS_MARGINS_ROUTE, label: 'Márgenes', flag: 'procurement.margins' },
  { href: PURCHASES_PRICES_ROUTE, label: 'Precios de compra', flag: 'procurement.margins' },
]

/** The pages of Compras that are turned on: orders, invoices, margins and purchase prices. */
export function PurchasesTabs({ current }: { current: string }) {
  const isOn = useFlags()
  return <PageTabs label="Compras" tabs={TABS.filter((tab) => isOn(tab.flag))} current={current} />
}
