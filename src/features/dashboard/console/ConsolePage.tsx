import { useContext, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import {
  loadBoard,
  moveOrder,
  type ConsoleBoard as Board,
  type ConsoleCard,
  type MoveTarget,
} from '../../../shared/api/console'
import { LOGIN_ROUTE, SWITCH_ROUTE } from '../../auth/routes'
import { ThemeToggle } from '../../theme/ThemeToggle'
import { loadAlertRules, type AlertEvent } from '../alerts/alerts-api'
import { DashboardServices } from '../api/services'
import { BillDialog } from '../payments/BillDialog'
import { ShiftControl } from '../payments/ShiftControl'
import { BlockFailure } from '../blocks'
import { lowRatingText, type StreamEvent } from '../console-stream'
import {
  loadTables,
  loadTickets,
  markServed,
  type Ticket,
  type TicketLine,
} from '../take-order/take-order-api'
import { useResource, type Resource } from '../use-resource'
import { ConsoleBoard } from './ConsoleBoard'
import { ApiError } from '../../../shared/api/errors'
import { InstallHint } from './InstallHint'
import { OfflineBanner, OfflinePanel } from './offline/OfflinePanel'
import { useOfflineMoves } from './offline/use-offline-moves'
import { PushToggle } from './PushToggle'
import { TableCalls } from './TableCalls'
import { TicketsBoard } from './TicketsBoard'
import {
  kitchenTickets,
  madridTime,
  markLate,
  moveCard,
  nextMove,
  orderNumber,
  printerWarning,
  soldOutChange,
  tableCall,
  venuePause,
  type Pause,
} from './console-board'
import { createChime, readSoundPreference, saveSoundPreference } from './sound'

const FORBIDDEN = 'No tienes permiso para ver los pedidos.'
const MINUTE_MS = 60_000
const CLOCK_MS = 15_000
const PILL =
  'inline-flex items-center rounded-full border-[length:var(--line-ui)] px-3 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const BANNER = 'px-4 py-3 [font:var(--text-body)] font-bold'
const HEADER_BUTTON =
  'min-h-12 border-[length:var(--line-ui)] border-ink px-4 [font:var(--text-body)]'

const RELOAD_ON: readonly string[] = [
  'order.created',
  'order.status_changed',
  'order.items_sent',
  'resync',
]

const soundCue = (data: unknown) =>
  typeof data === 'object' && data !== null && (data as { sound_cue?: unknown }).sound_cue === true

/** The order id of a late_order alert, or undefined for any other alert. */
function lateOrderId(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined
  const { kind, order_id: orderId } = data as { kind?: unknown; order_id?: unknown }
  return kind === 'late_order' && typeof orderId === 'string' ? orderId : undefined
}

const ALERTS: Record<string, string> = {
  low_stock: 'Un producto está por debajo de su mínimo de stock.',
  print_failed: 'Una impresora no responde.',
  data_request: 'Un cliente pide borrar sus datos.',
}

/** What to say about the alerts that only arrive while the owner has their sound on. */
function alertText(data: unknown): string | undefined {
  const kind = (data as { kind?: unknown } | null)?.kind
  return typeof kind === 'string' && Object.hasOwn(ALERTS, kind) ? ALERTS[kind] : undefined
}

const soldOutText = (count: number) =>
  count === 1 ? '1 producto agotado' : `${count} productos agotados`

function pauseText(pause: Pause): string {
  return pause.until
    ? `Pedidos online en pausa hasta las ${madridTime(pause.until)}`
    : 'Pedidos online en pausa'
}

/** The live bar console: three columns of today's orders, moved with one tap and kept current by the stream. */
export function ConsolePage() {
  const { api, connect } = useContext(DashboardServices)
  const me = useResource(() => api.me())
  const permissions = me.data?.permissions ?? []
  const canView = permissions.includes('orders.view')
  const canMove = permissions.includes('console.status')
  const canCharge = permissions.includes('payments.collect')
  const canComp = permissions.includes('payments.comp')
  const canRefund = permissions.includes('payments.refund')
  const canShift = permissions.includes('shifts.manage')
  const canSeeTickets = canView && permissions.includes('orders.take')
  const board = useResource<Board | null>(
    () => (canView ? loadBoard() : Promise.resolve(null)),
    canView,
  )
  const tickets = useResource(
    () => (canSeeTickets ? loadTickets() : Promise.resolve([])),
    canSeeTickets,
  )
  const tables = useResource(
    () => (canSeeTickets ? loadTables() : Promise.resolve([])),
    canSeeTickets,
  )

  const rules = useResource(() => (canView ? loadAlertRules() : Promise.resolve(null)), canView)
  /** Whether the owner left the sound of an event on. Without the rules it sounds, so no order is missed. */
  const sounds = (event: AlertEvent) =>
    soundOn &&
    rules.data?.rules.find((rule) => rule.event === event && rule.channel === 'sound')?.enabled !==
      false

  const ticketList = tickets.data ?? []

  const [offlineSince, setOfflineSince] = useState<Date | null>(null)
  const online = offlineSince === null
  const [pause, setPause] = useState<Pause>({ paused: false, until: null })
  const [soldOut, setSoldOut] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const [printerFault, setPrinterFault] = useState('')
  const [calls, setCalls] = useState<string[]>([])
  const [charging, setCharging] = useState<{ id: string; number: string } | null>(null)
  const [serving, setServing] = useState(false)
  const [lateIds, setLateIds] = useState<ReadonlySet<string>>(new Set())
  const [soundOn, setSoundOn] = useState(readSoundPreference)
  const [shiftTick, setShiftTick] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [chime] = useState(createChime)
  const wasOffline = useRef(false)
  const [movingIds, setMovingIds] = useState<string[]>([])

  const reloadAll = () => {
    board.reload()
    tickets.reload()
  }

  const loadPause = useEffectEvent(() => {
    api.venueStatus().then(
      (status) => setPause({ paused: status.paused, until: status.pause?.until ?? null }),
      () => {},
    )
  })

  const offline = useOfflineMoves(online, reloadAll)

  const onEvent = useEffectEvent((event: StreamEvent) => {
    if (RELOAD_ON.includes(event.type)) reloadAll()
    if (event.type === 'resync') loadPause()
    if (event.type === 'order.items_sent' && sounds('order.created')) chime.play()
    if (event.type === 'order.created' && sounds('order.created') && soundCue(event.data))
      chime.play()
    const lateId = event.type === 'alert.raised' ? lateOrderId(event.data) : undefined
    if (lateId !== undefined) {
      setLateIds((current) => new Set(current).add(lateId))
      board.reload()
      if (sounds('order.late')) chime.play('late')
    }
    const alert = event.type === 'alert.raised' ? alertText(event.data) : undefined
    if (alert !== undefined) {
      setNotice(alert)
      if (soundOn) chime.play('late')
    }
    const lowRating = lowRatingText(event)
    if (lowRating !== undefined) setNotice(lowRating)
    if (event.type === 'print.failed') {
      const warning = printerWarning(event.data)
      if (warning) setPrinterFault(warning)
    }
    const call = event.type === 'table.called' ? tableCall(event.data) : undefined
    if (call !== undefined) {
      setCalls((current) => [...new Set([...current, call.text])])
      if (soundOn) chime.play()
    }
    if (event.type === 'menu.availability')
      setSoldOut((current) => soldOutChange(current, event.data))
    if (event.type === 'venue.status') {
      const next = venuePause(event.data)
      if (next) setPause(next)
    }
  })

  const onStatus = useEffectEvent((isOnline: boolean) => {
    setOfflineSince((since) => (isOnline ? null : (since ?? new Date())))
    if (isOnline && wasOffline.current) {
      reloadAll()
      loadPause()
    }
    wasOffline.current = !isOnline
  })

  const reloadEveryMinute = useEffectEvent(() => {
    reloadAll()
    rules.reload()
  })

  useEffect(() => {
    if (!soundOn) return
    const unlock = () => void chime.unlock()
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [soundOn, chime])

  useEffect(() => {
    if (!canView) return
    return connect({ onEvent, onStatus })
  }, [canView, connect])

  useEffect(() => {
    if (!canView) return
    loadPause()
    const minutes = setInterval(reloadEveryMinute, MINUTE_MS)
    return () => clearInterval(minutes)
  }, [canView, api])

  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), CLOCK_MS)
    return () => clearInterval(clock)
  }, [])

  /** Moves an order. Its button stays disabled until the answer, so a double tap sends one move. */
  async function move(card: ConsoleCard) {
    setMovingIds((ids) => [...ids, card.id])
    await sendMove(card)
    setMovingIds((ids) => ids.filter((id) => id !== card.id))
  }

  async function sendMove(card: ConsoleCard) {
    const before = board.data
    if (!before) return
    const { to } = nextMove(card.status)
    const number = orderNumber(card.number)
    setNotice('')
    if (!online || offline.pending.length > 0) return keepMove(card, to)
    board.update(moveCard(before, card.id, to))
    try {
      if ((await moveOrder(card.id, to, crypto.randomUUID())) === 'moved') return
      board.update(before)
      setNotice(`Otro dispositivo ya ha movido el pedido ${number}.`)
      board.reload()
    } catch (error) {
      board.update(before)
      if (error instanceof ApiError && error.kind === 'network') return keepMove(card, to)
      setNotice(`No se pudo mover el pedido ${number}. Inténtalo de nuevo.`)
    }
  }

  /** Keeps a tap on the tablet until there is network. Once one waits, the next ones wait behind it. */
  async function keepMove(card: ConsoleCard, to: MoveTarget) {
    try {
      await offline.keep({
        id: crypto.randomUUID(),
        order_id: card.id,
        to,
        tapped_at: new Date().toISOString(),
        number: card.number,
        by: me.data?.displayName ?? '',
      })
    } catch {
      setNotice(`No se pudo guardar el cambio del pedido ${orderNumber(card.number)}.`)
    }
  }

  async function serve(ticket: Ticket, line: TicketLine) {
    const number = orderNumber(ticket.number)
    setNotice('')
    setServing(true)
    try {
      const result = await markServed(ticket.id, line.id)
      if (result.kind === 'ok') {
        tickets.update(ticketList.map((other) => (other.id === ticket.id ? result.ticket : other)))
      } else {
        setNotice(`La cuenta ${number} ha cambiado. Se ha actualizado.`)
        tickets.reload()
      }
    } catch {
      setNotice(`No se pudo marcar el plato de la cuenta ${number}. Inténtalo de nuevo.`)
    } finally {
      setServing(false)
    }
  }

  async function toggleSound() {
    const next = soundOn ? false : await chime.unlock()
    setSoundOn(next)
    saveSoundPreference(next)
  }

  if ([me, board, tickets].some((resource) => resource.error?.kind === 'unauthorized')) {
    return <Navigate to={LOGIN_ROUTE} replace />
  }

  const shown =
    board.data &&
    offline.pending.reduce(
      (current, move) => moveCard(current, move.order_id, move.to),
      markLate(board.data, lateIds),
    )
  /** Without network the last answer stays on the screen. */
  const lost = ({ error, data }: Pick<Resource<unknown>, 'error' | 'data'>) =>
    error && !(error.kind === 'network' && data)
  const sentTickets = kitchenTickets(ticketList)
  const empty =
    shown &&
    shown.new.length + shown.preparing.length + shown.ready.length + sentTickets.length === 0

  return (
    <main className="flex min-h-dvh flex-col bg-paper font-body text-ink">
      <header className="flex flex-wrap items-center gap-x-1.5 gap-y-2 border-b-[length:var(--line-ui)] border-ink p-3 md:gap-3">
        <h1 className="flex flex-col">
          <span className="[font:var(--text-band-label)] text-naranja-text">Praza</span>
          <span className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            Consola
          </span>
        </h1>
        <span className={`${PILL} ${pause.paused ? 'border-vino text-vino' : 'border-olive'}`}>
          {pause.paused ? 'Pausado' : 'Aceptando pedidos'}
        </span>
        <span className={`${PILL} ${online ? 'border-ink' : 'border-vino bg-vino text-paper'}`}>
          {online ? 'En línea' : 'Sin conexión'}
        </span>
        <button
          type="button"
          onClick={() => void toggleSound()}
          aria-pressed={soundOn}
          className={`${HEADER_BUTTON} ${soundOn ? 'bg-paper-deep' : 'bg-naranja text-on-naranja'}`}
        >
          {soundOn ? 'Sonido activo' : 'Activar sonido'}
        </button>
        {canView && <PushToggle />}
        <ThemeToggle />
        <Link to={SWITCH_ROUTE} className="inline-flex min-h-12 items-center underline">
          Cambiar de persona
        </Link>
        <time className="ml-auto [font:var(--text-display-m)] tabular-nums">{madridTime(now)}</time>
      </header>

      <InstallHint />
      {canShift && <ShiftControl refresh={shiftTick} />}

      {!online && (
        <OfflineBanner
          since={offlineSince}
          pending={offline.pending.length}
          seconds={offline.seconds}
          onRetry={() => void offline.send()}
        />
      )}
      <TableCalls
        calls={calls}
        onAttended={(call) => setCalls((current) => current.filter((other) => other !== call))}
      />
      {printerFault && (
        <div
          role="alert"
          className={`${BANNER} flex flex-wrap items-center justify-between gap-3 bg-vino text-paper`}
        >
          <span>{printerFault}</span>
          <button
            type="button"
            onClick={() => setPrinterFault('')}
            className="min-h-12 border-[length:var(--line-ui)] border-paper px-4"
          >
            Cerrar aviso
          </button>
        </div>
      )}
      {pause.paused && <p className={`${BANNER} bg-vino text-paper`}>{pauseText(pause)}</p>}
      {soldOut.length > 0 && (
        <p className={`${BANNER} bg-paper-deep`}>{soldOutText(soldOut.length)}</p>
      )}
      {notice && (
        <p role="status" className={`${BANNER} bg-paper-deep`}>
          {notice}
        </p>
      )}

      {me.loading ? (
        <p className="p-4">Cargando…</p>
      ) : !canView ? (
        <p className="p-4 [font:var(--text-body)] text-vino">{FORBIDDEN}</p>
      ) : board.error && lost(board) ? (
        <div className="p-4">
          <BlockFailure error={board.error} forbidden={FORBIDDEN} onRetry={board.reload} />
        </div>
      ) : !shown ? (
        <p className="p-4">Cargando…</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="flex min-w-0 flex-1 flex-col">
            {empty && (
              <p className="px-4 pt-4 [font:var(--text-body)]">No hay pedidos ahora mismo.</p>
            )}
            {lost(tickets) && (
              <div role="alert" className={`${BANNER} flex flex-wrap items-center gap-3 text-vino`}>
                No se pudieron cargar las cuentas de mesa.
                <button type="button" onClick={tickets.reload} className={HEADER_BUTTON}>
                  Reintentar cuentas
                </button>
              </div>
            )}
            {sentTickets.length > 0 && (
              <TicketsBoard
                tickets={sentTickets}
                tables={tables.data ?? []}
                canServe={canMove}
                canCharge={canCharge}
                disabled={!online || serving}
                onServe={serve}
                onCharge={setCharging}
              />
            )}
            <ConsoleBoard
              board={shown}
              movingIds={movingIds}
              canMove={canMove}
              canCharge={canCharge}
              onMove={(card) => void move(card)}
              onCharge={setCharging}
            />
          </div>
          <OfflinePanel
            online={online}
            pending={offline.pending}
            report={offline.report}
            onDismiss={offline.dismiss}
          />
        </div>
      )}
      {charging && (
        <BillDialog
          orderId={charging.id}
          number={orderNumber(charging.number)}
          canComp={canComp}
          canAsk={permissions.includes('orders.take')}
          canRefund={canRefund}
          onClose={() => setCharging(null)}
          onChanged={() => {
            reloadAll()
            setShiftTick((tick) => tick + 1)
          }}
        />
      )}
    </main>
  )
}
