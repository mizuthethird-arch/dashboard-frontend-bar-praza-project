import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { REPORTS_CLOSE_ROUTE } from '../auth/routes'
import type { ReportsToday } from './api/contracts'
import type { ApiError } from './api/client'
import { BlockFailure, Skeleton } from './blocks'
import { euro } from './format'

const FORBIDDEN = 'No tienes permiso para ver los datos de hoy.'

const KPI_LABELS = [
  ['pedidos', 'Pedidos hoy'],
  ['ventas', 'Ventas por la app'],
  ['ticket', 'Ticket medio'],
  ['app', 'App vs WhatsApp'],
] as const

function Card({
  id,
  label,
  tone,
  busy,
  children,
}: {
  id: string
  label: string
  tone: 'paper' | 'vino'
  busy?: boolean
  children: ReactNode
}) {
  const palette = tone === 'vino' ? 'bg-vino text-paper' : 'bg-paper-deep text-ink'
  return (
    <section
      aria-labelledby={id}
      aria-busy={busy}
      className={`flex min-w-0 flex-col gap-2 border-[length:var(--line-hair)] border-ink p-4 shadow-block ${palette}`}
    >
      <h2 id={id} className="[font:var(--text-small)]">
        {label}
      </h2>
      {children}
    </section>
  )
}

/** The four figures for the day: orders, sales in the app, average ticket and app against WhatsApp. */
export function KpiCards({
  today,
  error,
  onRetry,
}: {
  today: ReportsToday | undefined
  error: ApiError | undefined
  onRetry: () => void
}) {
  if (!today && error) {
    return (
      <div className="col-span-full border-[length:var(--line-hair)] border-ink bg-paper-deep p-4 shadow-block">
        <BlockFailure error={error} forbidden={FORBIDDEN} onRetry={onRetry} />
      </div>
    )
  }
  if (!today) {
    return (
      <>
        {KPI_LABELS.map(([key, label]) => (
          <Card key={key} id={`kpi-${key}`} label={label} tone="paper" busy>
            <Skeleton lines={2} />
          </Card>
        ))}
      </>
    )
  }

  const app = today.appVsWhatsapp
  const pending = app.status === 'pending'
  return (
    <>
      <Card id="kpi-pedidos" label="Pedidos hoy" tone="paper">
        <p className="[font:var(--text-heading)] sm:[font:var(--text-display-m)] xl:[font:var(--text-display-l)]">
          {today.orders.total}
        </p>
        <p className="[font:var(--text-small)] text-ink-muted">
          {`${today.orders.new} nuevos · ${today.orders.inProgress} en curso`}
        </p>
      </Card>
      <Card id="kpi-ventas" label="Ventas por la app" tone="paper">
        <p className="[font:var(--text-heading)] sm:[font:var(--text-display-m)] xl:[font:var(--text-display-l)]">
          {euro(today.appSalesCents)}
        </p>
        <p className="[font:var(--text-small)] text-ink-muted">Cobro en barra</p>
      </Card>
      <Card id="kpi-ticket" label="Ticket medio" tone="paper">
        <p className="[font:var(--text-heading)] sm:[font:var(--text-display-m)] xl:[font:var(--text-display-l)]">
          {today.avgTicketCents === null ? '—' : euro(today.avgTicketCents)}
        </p>
        <p className="[font:var(--text-small)] text-ink-muted">{`${today.avgTicketOrders} pedidos`}</p>
      </Card>
      <Card id="kpi-app" label="App vs WhatsApp" tone="vino">
        <p className="[font:var(--text-heading)] sm:[font:var(--text-display-m)] xl:[font:var(--text-display-l)]">
          {pending || app.appPct === null ? '—' : `${app.appPct} %`}
        </p>
        <p className="[font:var(--text-small)]">
          <span>
            {pending
              ? `Pendiente del recuento de ${app.daysRequired} días`
              : `Últimos ${app.daysCounted} días`}
          </span>
          {' · '}
          <Link to={REPORTS_CLOSE_ROUTE} className="underline">
            Añadir recuento
          </Link>
        </p>
      </Card>
    </>
  )
}
