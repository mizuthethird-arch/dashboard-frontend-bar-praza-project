import { useContext, useEffect, useEffectEvent, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { LOGIN_ROUTE, SWITCH_ROUTE } from '../../auth/routes'
import { ThemeToggle } from '../../theme/ThemeToggle'
import { DashboardServices } from '../api/services'
import { BlockFailure } from '../blocks'
import { channelLabel, madridTime, orderNumber } from '../console/console-board'
import { SECONDARY, useSave } from '../hours/parts'
import { CloseButton, TeamDialog } from '../team/TeamDialog'
import { useResource } from '../use-resource'
import {
  allDay,
  LATE_MINUTES,
  pendingCards,
  recentCards,
  summaryOf,
  waitOf,
  WARN_MINUTES,
  type StationCard,
} from './kitchen-board'
import { loadBoards, moveTicket, type StationBoard } from './kitchen-api'

const FORBIDDEN = 'No tienes permiso para ver los pedidos.'
const STATION_KEY = 'bp_kitchen_station'
const REFRESH_MS = 15_000
const TICK_MS = 1000
const MINUTE_MS = 60_000
const PILL =
  'inline-flex items-center rounded-full border-[length:var(--line-ui)] px-3 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const CARD_LOOK = {
  ok: 'border-[length:var(--line-ui)] border-ink',
  warn: 'border-[length:var(--line-bold)] border-naranja',
  late: 'border-[length:var(--line-bold)] border-vino',
}

function TicketCard({
  card,
  now,
  showStation,
  onReady,
}: {
  card: StationCard
  now: Date
  showStation: boolean
  /** Unset for someone who may look but not mark. */
  onReady?: () => void
}) {
  const number = orderNumber(card.number)
  const wait = waitOf(card.sent_at, now)
  return (
    <article
      aria-label={`Comanda ${number}, ${card.stationName}`}
      className={`flex flex-col gap-3 bg-paper p-4 ${CARD_LOOK[wait.level]}`}
    >
      <header className="flex flex-wrap items-center gap-3">
        <span className="[font:var(--text-display-m)]">{number}</span>
        <span className={`${PILL} border-ink`}>
          {card.table_label ? `Mesa ${card.table_label}` : channelLabel(card.channel)}
        </span>
        <span
          className={`ml-auto [font:var(--text-subheading)] tabular-nums ${wait.level === 'late' ? 'text-vino' : ''}`}
        >
          {wait.text}
        </span>
      </header>
      {wait.level === 'late' && (
        <span className={`${PILL} self-start border-vino bg-vino text-paper`}>Retrasado</span>
      )}
      {showStation && <p className="[font:var(--text-small)]">{card.stationName}</p>}
      <ul className="flex flex-col gap-2 [font:var(--text-subheading)]">
        {card.lines.map((line) => (
          <li key={line.id}>
            <span className="font-bold tabular-nums">{line.qty}×</span> {line.name}
            {line.modifiers.length > 0 && (
              <p className="[font:var(--text-body)]">{line.modifiers.join(' · ')}</p>
            )}
            {line.note && (
              <p className="mt-1 border-[length:var(--line-hair)] border-dashed border-ink px-3 py-2 [font:var(--text-body)]">
                {line.note}
              </p>
            )}
            {!line.routed && (
              <p className="[font:var(--text-small)] text-vino">
                Sin estación: sale en todas las pantallas
              </p>
            )}
          </li>
        ))}
      </ul>
      {onReady && (
        <button
          type="button"
          aria-label={`Listo ${number}, ${card.stationName}`}
          onClick={onReady}
          className="mt-auto min-h-14 border-[length:var(--line-ui)] border-ink bg-naranja px-4 [font:var(--text-subheading)] text-on-naranja shadow-block"
        >
          Listo
        </button>
      )}
    </article>
  )
}

function RecallDialog({
  cards,
  now,
  onRecall,
  onClose,
}: {
  cards: StationCard[]
  now: Date
  onRecall?: (card: StationCard) => void
  onClose: () => void
}) {
  const minutesSince = (at: string | null) =>
    Math.max(0, Math.floor((now.getTime() - Date.parse(String(at))) / MINUTE_MS))
  return (
    <TeamDialog drawer label="Recuperar comanda" onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="[font:var(--text-heading)]">Recuperar comanda</h2>
          <p className="[font:var(--text-small)] text-ink-muted">Últimos 30 min</p>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      {cards.length === 0 && <p>No hay comandas listas en los últimos 30 minutos.</p>}
      <ul className="flex flex-col gap-3">
        {cards.map((card) => (
          <li
            key={`${card.stationId}-${card.id}`}
            className="flex flex-col gap-2 border-2 border-ink p-3"
          >
            <p className="[font:var(--text-subheading)]">{orderNumber(card.number)}</p>
            <p>{summaryOf(card)}</p>
            <p className="[font:var(--text-small)] text-ink-muted">
              {[`Listo hace ${minutesSince(card.ready_at)} min`, card.ready_by, card.stationName]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {onRecall && (
              <button
                type="button"
                aria-label={`Recuperar ${orderNumber(card.number)}, ${card.stationName}`}
                onClick={() => onRecall(card)}
                className={`${SECONDARY} self-start`}
              >
                Recuperar
              </button>
            )}
          </li>
        ))}
      </ul>
    </TeamDialog>
  )
}

function Side({ cards }: { cards: StationCard[] }) {
  return (
    <aside className="flex flex-col gap-6 border-[length:var(--line-ui)] border-ink bg-paper-deep p-4 lg:w-72 lg:flex-none">
      <section aria-labelledby="all-day" className="flex flex-col gap-2">
        <h2 id="all-day" className="[font:var(--text-heading)]">
          Todo el día
        </h2>
        <p className="[font:var(--text-small)] text-ink-muted">Pendiente en esta pantalla</p>
        <ul>
          {allDay(cards).map(({ name, qty }) => (
            <li key={name} className="flex justify-between gap-3 border-b border-ink py-2">
              <span>{name}</span>
              <span className="font-bold tabular-nums">{qty}</span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="times" className="flex flex-col gap-2">
        <h2 id="times" className="[font:var(--text-heading)]">
          Tiempos
        </h2>
        <p className="flex justify-between">
          Aviso a los <span>{WARN_MINUTES} min</span>
        </p>
        <p className="flex justify-between">
          Retrasado a los <span>{LATE_MINUTES} min</span>
        </p>
      </section>
    </aside>
  )
}

/** The station this tablet shows: the one picked before, or all of them when it is gone. */
const shownOf = (boards: StationBoard[], stationId: string) => {
  const chosen = boards.filter((board) => board.station.id === stationId)
  return chosen.length > 0 ? chosen : boards
}

/** "Pantalla de cocina": what each station has to prepare, marked ready with one tap. */
export function KitchenPage() {
  const { api, connect } = useContext(DashboardServices)
  const me = useResource(() => api.me())
  const permissions = me.data?.permissions ?? []
  const canView = permissions.includes('orders.view')
  const canMove = permissions.includes('console.status')
  const boards = useResource<StationBoard[] | null>(
    () => (canView ? loadBoards() : Promise.resolve(null)),
    canView,
  )
  const [stationId, setStationId] = useState(() => localStorage.getItem(STATION_KEY) ?? '')
  const [online, setOnline] = useState(true)
  const [now, setNow] = useState(() => new Date())
  const [recalling, setRecalling] = useState(false)
  const [undo, setUndo] = useState<StationCard | null>(null)
  const { saving, status, run } = useSave()

  const reload = useEffectEvent(boards.reload)
  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), TICK_MS)
    return () => clearInterval(clock)
  }, [])
  useEffect(() => {
    if (!canView) return
    const refresh = setInterval(reload, REFRESH_MS)
    const stop = connect({
      onEvent: () => reload(),
      onStatus: (isOnline) => {
        setOnline(isOnline)
        if (isOnline) reload()
      },
    })
    return () => {
      clearInterval(refresh)
      stop()
    }
  }, [canView, connect])

  if ([me, boards].some((resource) => resource.error?.kind === 'unauthorized')) {
    return <Navigate to={LOGIN_ROUTE} replace />
  }

  const all = boards.data ?? []
  const shown = shownOf(all, stationId)
  const showsAll = shown.length > 1
  const cards = pendingCards(shown)

  const pick = (id: string) => {
    localStorage.setItem(STATION_KEY, id)
    setStationId(id)
  }
  const move = (card: StationCard, to: 'bump' | 'recall') =>
    run(
      async () => {
        await moveTicket(card.stationId, card.id, to)
        setUndo(to === 'bump' ? card : null)
        setRecalling(false)
        boards.reload()
      },
      to === 'recall' ? `${orderNumber(card.number)} vuelve a la pantalla.` : '',
    )
  const tabs = [
    ...all.map(({ station, tickets }) => ({
      id: station.id,
      label: `${station.name} · ${tickets.length}`,
      isShown: !showsAll && shown[0]?.station.id === station.id,
    })),
    ...(all.length > 1 ? [{ id: '', label: 'Todas', isShown: showsAll }] : []),
  ]

  return (
    <main className="flex min-h-dvh flex-col bg-paper font-body text-ink">
      <header className="flex flex-wrap items-center gap-3 border-b-[length:var(--line-ui)] border-ink p-3">
        <h1 className="flex flex-col">
          <span className="[font:var(--text-band-label)] text-naranja-text">Praza</span>
          <span className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            Cocina
          </span>
        </h1>
        <nav aria-label="Estaciones" className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={tab.isShown}
              onClick={() => pick(tab.id)}
              className={`min-h-12 border-[length:var(--line-ui)] border-ink px-4 ${tab.isShown ? 'bg-ink text-paper' : 'bg-paper'}`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <span className={`${PILL} ${online ? 'border-ink' : 'border-vino bg-vino text-paper'}`}>
          {online ? 'En línea' : 'Sin conexión'}
        </span>
        <button type="button" onClick={() => setRecalling(true)} className={SECONDARY}>
          Recuperar
        </button>
        <Link to={SWITCH_ROUTE} className="inline-flex min-h-12 items-center underline">
          Cambiar de persona
        </Link>
        <ThemeToggle />
        <time className="ml-auto [font:var(--text-display-m)] tabular-nums">{madridTime(now)}</time>
      </header>
      <div className="flex flex-wrap items-center gap-3 px-4 pt-3 empty:hidden">
        {status}
        {undo && (
          <>
            <p role="status">{`${orderNumber(undo.number)} listo en ${undo.stationName}.`}</p>
            <button
              type="button"
              disabled={saving}
              onClick={() => void move(undo, 'recall')}
              className={SECONDARY}
            >
              Deshacer
            </button>
          </>
        )}
      </div>
      {me.data && !canView ? (
        <p className="p-4 text-vino">{FORBIDDEN}</p>
      ) : boards.data ? (
        <div className="flex flex-1 flex-col gap-4 p-4 lg:flex-row lg:items-start">
          <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4">
            {all.length === 0 && (
              <p>Todavía no hay estaciones. Créalas en Hardware · Estaciones e impresoras.</p>
            )}
            {all.length > 0 && cards.length === 0 && <p>No hay nada pendiente.</p>}
            {cards.map((card) => (
              <TicketCard
                key={`${card.stationId}-${card.id}`}
                card={card}
                now={now}
                showStation={showsAll}
                onReady={canMove ? () => void move(card, 'bump') : undefined}
              />
            ))}
          </div>
          <Side cards={cards} />
        </div>
      ) : boards.error ? (
        <div className="p-4">
          <BlockFailure error={boards.error} forbidden={FORBIDDEN} onRetry={boards.reload} />
        </div>
      ) : (
        <p className="p-4">Cargando…</p>
      )}
      {recalling && (
        <RecallDialog
          cards={recentCards(shown)}
          now={now}
          onRecall={canMove ? (card) => void move(card, 'recall') : undefined}
          onClose={() => setRecalling(false)}
        />
      )}
    </main>
  )
}
