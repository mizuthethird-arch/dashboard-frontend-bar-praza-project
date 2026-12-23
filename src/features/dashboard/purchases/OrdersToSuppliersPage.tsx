import { useContext, useState } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, PURCHASES_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { euro } from '../format'
import { PRIMARY } from '../hours/parts'
import { NoticeToast } from '../NoticeToast'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { Tag } from '../Tag'
import { useResource } from '../use-resource'
import { NewOrderDialog } from './NewOrderDialog'
import { deliveryDay, FORBIDDEN, linesText, orderCode, orderState, orderTotal } from './order-text'
import { OrderDialog } from './OrderDialog'
import { PurchasesTabs } from './PurchasesTabs'
import { loadOrders, type PurchaseOrder } from './purchases-api'
import { ReceiveDrawer } from './ReceiveDrawer'
import { SendOrderDialog } from './SendOrderDialog'

type Step = 'send' | 'receive' | 'view'
type Open = { step: Step; order: PurchaseOrder }

const STEP_NAMES: Record<Step, string> = { send: 'Enviar', receive: 'Recibir', view: 'Ver' }
const ROW_BUTTON = 'min-h-11 border-2 border-ink bg-paper px-3 whitespace-nowrap'

function nextStep(order: PurchaseOrder, canManage: boolean): Step {
  if (order.status === 'draft') return canManage ? 'send' : 'view'
  return order.status === 'received' ? 'view' : 'receive'
}

function OrderRow({
  order,
  step,
  onOpen,
}: {
  order: PurchaseOrder
  step: Step
  onOpen: (step: Step) => void
}) {
  const state = orderState(order)
  const total = orderTotal(order)
  const code = orderCode(order)
  return (
    <tr>
      <td className={CELL}>
        <button
          type="button"
          aria-label={`Detalle de ${code}`}
          onClick={() => onOpen('view')}
          className="min-h-11 font-bold tabular-nums whitespace-nowrap"
        >
          {code}
        </button>
      </td>
      <td className={CELL}>{order.supplier_name}</td>
      <td className={CELL}>{linesText(order)}</td>
      <td className={`${CELL} whitespace-nowrap tabular-nums`}>
        {total === null ? '—' : euro(total)}
      </td>
      <td className={CELL}>
        <Tag tone={state.tone}>{state.words}</Tag>
      </td>
      <td className={`${CELL} whitespace-nowrap`}>{deliveryDay(order.delivery_date)}</td>
      <td className={`${CELL} text-right`}>
        {state.tone !== 'ok' && (
          <button
            type="button"
            aria-label={`${STEP_NAMES[step]} ${code}`}
            onClick={() => onOpen(step)}
            className={ROW_BUTTON}
          >
            {STEP_NAMES[step]}
          </button>
        )}
      </td>
    </tr>
  )
}

function NoOrders({ onCreate }: { onCreate: (() => void) | null }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="font-bold">No hay pedidos a proveedores</p>
      <p>Crea uno desde la lista de la compra: se rellena con lo que está bajo mínimo.</p>
      {onCreate && (
        <button type="button" onClick={onCreate} className={PRIMARY}>
          Crear pedido
        </button>
      )}
    </div>
  )
}

/** "Pedidos a proveedores": every order to a supplier with its state and its next step. */
export function OrdersToSuppliersPage() {
  const { api } = useContext(DashboardServices)
  const me = useResource(() => api.me())
  const orders = useResource(loadOrders)
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<Open | null>(null)
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(null)
  const canManage = me.data?.permissions.includes('procurement.manage') ?? false
  const all = orders.data ?? []
  const close = () => setOpen(null)

  const save = (saved: PurchaseOrder, title: string) => {
    const isNew = !all.some(({ id }) => id === saved.id)
    orders.update(isNew ? [saved, ...all] : all.map((row) => (row.id === saved.id ? saved : row)))
    setNotice({ title, text: `${orderCode(saved)} · ${saved.supplier_name}` })
    setCreating(false)
    close()
  }

  if (orders.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  return (
    <SectionPage
      route={PURCHASES_ROUTE}
      needs={['procurement.manage', 'stock.adjust']}
      caption="Compras · desde la lista de la compra de Stock"
      title="Pedidos a proveedores"
      action={
        canManage &&
        orders.data && (
          <button type="button" onClick={() => setCreating(true)} className={PRIMARY}>
            <span aria-hidden="true">+</span> Crear desde lista de la compra
          </button>
        )
      }
    >
      <PurchasesTabs current={PURCHASES_ROUTE} />
      <Block id="pedidos" title="Pedidos" busy={orders.loading}>
        {orders.data ? (
          all.length === 0 ? (
            <NoOrders onCreate={canManage ? () => setCreating(true) : null} />
          ) : (
            <DataTable
              headings={['Nº', 'Proveedor', 'Líneas', 'Total', 'Estado', 'Entrega', 'Acciones']}
            >
              {all.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  step={nextStep(order, canManage)}
                  onOpen={(step) => setOpen({ step, order })}
                />
              ))}
            </DataTable>
          )
        ) : orders.error ? (
          <BlockFailure error={orders.error} forbidden={FORBIDDEN} onRetry={orders.reload} />
        ) : (
          <Skeleton lines={4} />
        )}
      </Block>
      {creating && (
        <NewOrderDialog
          orders={all}
          onClose={() => setCreating(false)}
          onCreated={(order) => save(order, 'Borrador creado')}
        />
      )}
      {open?.step === 'send' && (
        <SendOrderDialog
          order={open.order}
          onClose={close}
          onSent={(order) => save(order, 'Pedido enviado')}
        />
      )}
      {open?.step === 'receive' && (
        <ReceiveDrawer
          order={open.order}
          onClose={close}
          onReceived={(order) => save(order, 'Recepción guardada')}
        />
      )}
      {open?.step === 'view' && (
        <OrderDialog
          order={open.order}
          onClose={close}
          onSendAgain={
            canManage && open.order.status === 'sent'
              ? () => setOpen({ step: 'send', order: open.order })
              : null
          }
        />
      )}
      {notice && <NoticeToast {...notice} onClose={() => setNotice(null)} />}
    </SectionPage>
  )
}
