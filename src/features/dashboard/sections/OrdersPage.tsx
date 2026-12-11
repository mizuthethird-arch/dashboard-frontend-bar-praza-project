import { useContext } from 'react'
import { ORDERS_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { OrdersToday } from '../OrdersToday'
import { useResource } from '../use-resource'
import { SectionPage } from './SectionPage'

const PAGE_SIZE = 50

/** Pedidos: the day's orders, newest first, read from the ordering service. */
export function OrdersPage() {
  const { api } = useContext(DashboardServices)
  const orders = useResource(() => api.orders(PAGE_SIZE))
  return (
    <SectionPage route={ORDERS_ROUTE} needs="orders.view" caption="Hoy · pedidos" title="Pedidos">
      <OrdersToday
        orders={orders.data?.items}
        error={orders.error}
        loading={orders.loading}
        onRetry={orders.reload}
      />
    </SectionPage>
  )
}
