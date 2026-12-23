import { useState } from 'react'
import { formatEuros } from '../../catalog/dish-form'
import { whenText } from '../bar/audit-format'
import { Card, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CAPTION, CELL } from '../stock/parts'
import { TeamTag } from '../team/TeamTag'
import {
  CHANNEL_NAMES,
  loadChannels,
  loadExternalOrders,
  pauseChannel,
  syncMenu,
  type Channel,
  type ExternalOrder,
  type MenuSync,
} from './channels-api'
import { ConnectDialog } from './ConnectDialog'

const STATUS: Record<Channel['status'], string> = {
  connected: 'Conectado',
  disconnected: 'Sin conectar',
  error: 'Con error',
}
const ORDER_STATUS: Record<string, string> = {
  received: 'Entrando en la consola',
  accepted: 'Aceptado',
  preparing: 'Preparando',
  ready: 'Listo',
  collected: 'Recogido',
  cancelled: 'Cancelado',
  rejected: 'Rechazado',
  failed: 'No entró: apúntalo a mano',
}
const REASONS: Record<string, string> = {
  product_unavailable: 'producto agotado',
  modifiers_required: 'falta elegir algo en un plato',
  not_accepting_orders: 'el bar no acepta pedidos',
  paused: 'canal en pausa',
}

const percentText = (value: number | null, sign = '') =>
  value === null ? '—' : `${sign}${String(value).replace('.', ',')} %`

function syncText({ sent, sold_out: soldOut, skipped }: MenuSync): string {
  const done = `Carta enviada: ${sent} productos y ${soldOut} agotados.`
  if (skipped.length === 0) return done
  return `${done} No se publican porque hay que elegir algo en ellos: ${skipped.join(', ')}.`
}

function ChannelCard({
  channel,
  onChange,
  onReload,
}: {
  channel: Channel
  onChange: (channel: Channel) => void
  onReload: () => void
}) {
  const [connecting, setConnecting] = useState(false)
  const [synced, setSynced] = useState('')
  const { saving, status, run } = useSave()
  const name = CHANNEL_NAMES[channel.id]
  const isConnected = channel.status !== 'disconnected'

  const sync = () =>
    void run(async () => {
      setSynced(syncText(await syncMenu(channel.id)))
      onReload()
    })
  const pause = () =>
    void run(async () => onChange(await pauseChannel(channel.id, channel.accepting)))

  return (
    <section
      aria-label={name}
      className="flex flex-col gap-4 border-2 border-ink bg-paper p-4 shadow-block"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="[font:var(--text-heading)]">{name}</h3>
        <TeamTag>{STATUS[channel.status]}</TeamTag>
      </div>
      <dl className="grid grid-cols-2 gap-3 [font:var(--text-small)]">
        <dt className={CAPTION}>Menú sincronizado</dt>
        <dd>{channel.menu_synced_at ? whenText(channel.menu_synced_at) : '—'}</dd>
        <dt className={CAPTION}>Comisión</dt>
        <dd>{percentText(channel.commission_pct)}</dd>
        <dt className={CAPTION}>Recargo en carta</dt>
        <dd>{percentText(channel.markup_pct, '+')}</dd>
        {isConnected && (
          <>
            <dt className={CAPTION}>Recibir pedidos</dt>
            <dd>{channel.accepting ? 'Abierto' : 'Pausado'}</dd>
          </>
        )}
      </dl>
      {channel.last_error && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {name} no responde. Se reintenta solo; mientras tanto, cambia la carta en su web.
        </p>
      )}
      {synced && (
        <p role="status" className="[font:var(--text-small)]">
          {synced}
        </p>
      )}
      {status}
      <div className="flex flex-wrap gap-3">
        {isConnected && (
          <>
            <button type="button" disabled={saving} onClick={sync} className={PRIMARY}>
              Sincronizar carta
            </button>
            <button type="button" disabled={saving} onClick={pause} className={SECONDARY}>
              {channel.accepting ? 'Pausar' : 'Reanudar'}
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setConnecting(true)}
          className={isConnected ? SECONDARY : PRIMARY}
        >
          {isConnected ? 'Cambiar datos' : `Conectar ${name}`}
        </button>
      </div>
      {connecting && (
        <ConnectDialog
          channel={channel}
          onClose={() => setConnecting(false)}
          onSaved={(saved) => {
            setConnecting(false)
            onChange(saved)
          }}
        />
      )}
    </section>
  )
}

function Channels({ items, onReload }: { items: Channel[]; onReload: () => void }) {
  const [changed, setChanged] = useState<Record<string, Channel>>({})
  const { saving, status, run } = useSave()
  const channels = items.map((item) => changed[item.id] ?? item)
  const open = channels.filter((item) => item.status !== 'disconnected' && item.accepting)

  const pauseAll = () =>
    void run(async () => {
      const paused = await Promise.all(open.map((item) => pauseChannel(item.id, true)))
      setChanged({ ...changed, ...Object.fromEntries(paused.map((item) => [item.id, item])) })
    }, 'Todos los canales están en pausa.')

  return (
    <>
      <div>
        <button
          type="button"
          disabled={saving || open.length === 0}
          onClick={pauseAll}
          className={SECONDARY}
        >
          Pausar todos los canales
        </button>
      </div>
      {status}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        {channels.map((channel) => (
          <ChannelCard
            key={channel.id}
            channel={channel}
            onChange={(next) => setChanged({ ...changed, [next.id]: next })}
            onReload={() => {
              setChanged({})
              onReload()
            }}
          />
        ))}
      </div>
    </>
  )
}

function orderStatus({ status, reason }: ExternalOrder): string {
  const words = ORDER_STATUS[status] ?? status
  return reason && REASONS[reason] ? `${words} · ${REASONS[reason]}` : words
}

/** The orders that came from the delivery platforms. */
export function ExternalOrdersCard() {
  return (
    <Card
      id="bandeja"
      title="Bandeja de pedidos de delivery"
      load={loadExternalOrders}
      forbidden="No tienes permiso para ver los pedidos."
    >
      {(orders) =>
        orders.length === 0 ? (
          <p>Todavía no ha entrado ningún pedido de delivery.</p>
        ) : (
          <DataTable headings={['Hora', 'Canal', 'Pedido externo', 'Nº bar', 'Total', 'Estado']}>
            {orders.map((order) => (
              <tr key={order.id}>
                <td className={CELL}>{whenText(order.received_at)}</td>
                <td className={CELL}>{CHANNEL_NAMES[order.provider]}</td>
                <td className={CELL}>{order.external_order_id}</td>
                <td className={CELL}>{order.order_number ? `#${order.order_number}` : '—'}</td>
                <td className={`${CELL} tabular-nums`}>{formatEuros(order.total_cents)} €</td>
                <td className={CELL}>{orderStatus(order)}</td>
              </tr>
            ))}
          </DataTable>
        )
      }
    </Card>
  )
}

/** "Delivery": Glovo, Uber Eats and Just Eat. */
export function DeliveryTab() {
  return (
    <>
      <Card
        id="delivery"
        title="Delivery"
        load={loadChannels}
        forbidden="No tienes permiso para gestionar los canales."
      >
        {(items, { reload }) => <Channels items={items} onReload={reload} />}
      </Card>
      <ExternalOrdersCard />
    </>
  )
}
