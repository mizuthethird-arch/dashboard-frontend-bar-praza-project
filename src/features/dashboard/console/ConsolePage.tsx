import { useContext, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import {
  loadBoard,
  moveOrder,
  type ConsoleBoard as Board,
  type ConsoleCard,
} from '../../../shared/api/console'
import { CONTROL } from '../../auth/controls'
import { LOGIN_ROUTE, SWITCH_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { BillDialog } from '../payments/BillDialog'
import { ShiftControl } from '../payments/ShiftControl'
import { BlockFailure } from '../blocks'
import { lowRatingText, type StreamEvent } from '../console-stream'
import { useResource } from '../use-resource'
import { ConsoleBoard } from './ConsoleBoard'
import { InstallHint } from './InstallHint'
import { PushToggle } from './PushToggle'
import {
  madridTime,
  markLate,
  moveCard,
  nextMove,
  orderNumber,
  soldOutChange,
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
  const board = useResource<Board | null>(
    () => (canView ? loadBoard() : Promise.resolve(null)),
    canView,
  )

  const [online, setOnline] = useState(true)
  const [pause, setPause] = useState<Pause>({ paused: false, until: null })
  const [soldOut, setSoldOut] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const [charging, setCharging] = useState<ConsoleCard | null>(null)
  const [lateIds, setLateIds] = useState<ReadonlySet<string>>(new Set())
  const [soundOn, setSoundOn] = useState(readSoundPreference)
  const [shiftTick, setShiftTick] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [chime] = useState(createChime)
  const wasOffline = useRef(false)

  const onEvent = useEffectEvent((event: StreamEvent) => {
    if (RELOAD_ON.includes(event.type)) board.reload()
    if (event.type === 'order.created' && soundOn && soundCue(event.data)) chime.play()
    const lateId = event.type === 'alert.raised' ? lateOrderId(event.data) : undefined
    if (lateId !== undefined) {
      setLateIds((current) => new Set(current).add(lateId))
      board.reload()
      if (soundOn) chime.play('late')
    }
    const lowRating = lowRatingText(event)
    if (lowRating !== undefined) setNotice(lowRating)
    if (event.type === 'menu.availability')
      setSoldOut((current) => soldOutChange(current, event.data))
    if (event.type === 'venue.status') {
      const next = venuePause(event.data)
      if (next) setPause(next)
    }
  })

  const onStatus = useEffectEvent((isOnline: boolean) => {
    setOnline(isOnline)
    if (isOnline && wasOffline.current) board.reload()
    wasOffline.current = !isOnline
  })

  const reloadBoard = useEffectEvent(() => board.reload())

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
    let live = true
    api.venueStatus().then(
      (status) => {
        if (live) setPause({ paused: status.paused, until: status.pause?.until ?? null })
      },
      () => {},
    )
    const minutes = setInterval(reloadBoard, MINUTE_MS)
    return () => {
      live = false
      clearInterval(minutes)
    }
  }, [canView, api])

  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), CLOCK_MS)
    return () => clearInterval(clock)
  }, [])

  async function move(card: ConsoleCard) {
    const before = board.data
    if (!before) return
    const { to } = nextMove(card.status)
    const number = orderNumber(card.number)
    setNotice('')
    board.update(moveCard(before, card.id, to))
    try {
      if ((await moveOrder(card.id, to, crypto.randomUUID())) === 'moved') return
      board.update(before)
      setNotice(`Otro dispositivo ya ha movido el pedido ${number}.`)
      board.reload()
    } catch {
      board.update(before)
      setNotice(`No se pudo mover el pedido ${number}. Inténtalo de nuevo.`)
    }
  }

  async function toggleSound() {
    const next = soundOn ? false : await chime.unlock()
    setSoundOn(next)
    saveSoundPreference(next)
  }

  if (me.error?.kind === 'unauthorized' || board.error?.kind === 'unauthorized') {
    return <Navigate to={LOGIN_ROUTE} replace />
  }

  const shown = board.data && markLate(board.data, lateIds)
  const empty = shown && shown.new.length + shown.preparing.length + shown.ready.length === 0

  return (
    <main className="flex min-h-dvh flex-col bg-paper font-body text-ink">
      <header className="flex flex-wrap items-center gap-3 border-b-[length:var(--line-ui)] border-ink p-3">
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
        <Link
          to={SWITCH_ROUTE}
          className={`${CONTROL} max-w-xs border-[length:var(--line-hair)] border-ink`}
        >
          Cambiar de persona
        </Link>
        <time className="ml-auto [font:var(--text-display-m)] tabular-nums">{madridTime(now)}</time>
      </header>

      <InstallHint />
      {canShift && <ShiftControl refresh={shiftTick} />}

      {!online && (
        <p role="alert" className={`${BANNER} bg-vino text-paper`}>
          Sin conexión. Reconectando… Los botones vuelven al recuperar la conexión.
        </p>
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
      ) : board.error ? (
        <div className="p-4">
          <BlockFailure error={board.error} forbidden={FORBIDDEN} onRetry={board.reload} />
        </div>
      ) : !shown ? (
        <p className="p-4">Cargando…</p>
      ) : (
        <>
          {empty && (
            <p className="px-4 pt-4 [font:var(--text-body)]">No hay pedidos ahora mismo.</p>
          )}
          <ConsoleBoard
            board={shown}
            canMove={canMove}
            canCharge={canCharge}
            disabled={!online}
            onMove={move}
            onCharge={setCharging}
          />
        </>
      )}
      {charging && (
        <BillDialog
          orderId={charging.id}
          number={orderNumber(charging.number)}
          canComp={canComp}
          canRefund={canRefund}
          onClose={() => setCharging(null)}
          onChanged={() => {
            board.reload()
            setShiftTick((tick) => tick + 1)
          }}
        />
      )}
    </main>
  )
}
