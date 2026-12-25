import type { ReactNode } from 'react'
import { Block } from '../blocks'
import { euro } from '../format'
import { shortDay, type Period } from './business-date'
import type { DayOrders, HourLoad, ProductSales, Report } from './informes-api'
import { changeText, periodText, pointsText } from './period'

const EMPTY = 'Sin pedidos en este periodo.'
const TRACK = 'h-6 border-2 border-ink bg-paper'
const CELL = 'border-b border-ink p-3 text-left align-middle'
const HEAD =
  'border-b-2 border-ink bg-paper-deep p-3 text-left [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'

const percent = (part: number, total: number) => Math.round((part / total) * 100)
const sum = <T,>(rows: T[], pick: (row: T) => number) =>
  rows.reduce((total, row) => total + pick(row), 0)

function Delta({ text, down }: { text: string | null; down?: boolean }) {
  if (!text) return null
  return <span className={`font-bold ${down ? 'text-vino' : 'text-olive'}`}>{text}</span>
}

const isDown = (text: string | null) => Boolean(text?.startsWith('−'))

/** One figure with its label and a line under it. An alert is drawn on the error colour. */
export function Kpi({
  id,
  label,
  value,
  alert = false,
  children,
}: {
  id: string
  label: string
  value: string
  alert?: boolean
  children: ReactNode
}) {
  const muted = alert ? '' : 'text-ink-muted'
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col gap-2 border-[length:var(--line-hair)] border-ink p-4 shadow-block ${alert ? 'bg-vino text-paper' : 'bg-paper-deep'}`}
    >
      <h2 id={id} className={`[font:var(--text-small)] ${muted}`}>
        {label}
      </h2>
      <p className="[font:var(--text-display-m)] tabular-nums">{value}</p>
      <p className={`[font:var(--text-small)] ${muted}`}>{children}</p>
    </section>
  )
}

/** The four figures of the period, each with its change against the period before. */
export function KpiRow({ report, previous }: { report: Report; previous: Period }) {
  const { summary, previousSummary, hours } = report
  const late = sum(hours, (hour) => hour.late)
  const ordersChange = changeText(summary.orders, previousSummary.orders)
  const salesChange = changeText(summary.revenue_cents, previousSummary.revenue_cents)
  const ticketChange = changeText(
    summary.average_ticket_cents,
    previousSummary.average_ticket_cents,
  )
  const points = pointsText(summary.on_time_pct, previousSummary.on_time_pct)
  const versus = ` vs. ${periodText(previous)}`
  const onTime = [points, `${late} retrasados`].filter(Boolean).join(' · ')
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi id="kpi-pedidos" label="Pedidos" value={String(summary.orders)}>
        <Delta text={ordersChange} down={isDown(ordersChange)} />
        {ordersChange && <span>{versus}</span>}
      </Kpi>
      <Kpi id="kpi-ventas" label="Ventas" value={euro(summary.revenue_cents)}>
        <Delta text={salesChange} down={isDown(salesChange)} />
      </Kpi>
      <Kpi
        id="kpi-ticket"
        label="Ticket medio"
        value={summary.average_ticket_cents === null ? '—' : euro(summary.average_ticket_cents)}
      >
        <Delta text={ticketChange} down={isDown(ticketChange)} />
      </Kpi>
      <Kpi
        id="kpi-tiempo"
        label="A tiempo"
        value={summary.on_time_pct === null ? '—' : `${summary.on_time_pct} %`}
      >
        <Delta text={onTime} down={isDown(points)} />
      </Kpi>
    </div>
  )
}

const dayLabel = (date: string) => shortDay(date).split(' ').slice(0, 2).join(' ')

/** Orders of each day, the app and the bar and table stacked. */
export function DaysCard({ days }: { days: DayOrders[] }) {
  const max = Math.max(0, ...days.map((day) => day.total))
  const best = days.find((day) => day.total === max)
  return (
    <Block id="dias" title="Pedidos por día">
      {max === 0 ? (
        <p>{EMPTY}</p>
      ) : (
        <>
          <p className="flex gap-4 [font:var(--text-small)] text-ink-muted">
            <span className="flex items-center gap-2">
              <i aria-hidden="true" className="size-3 border border-ink bg-naranja" />
              App
            </span>
            <span className="flex items-center gap-2">
              <i aria-hidden="true" className="size-3 border border-ink bg-ink" />
              Barra y mesa
            </span>
          </p>
          <div
            role="img"
            aria-label="Pedidos por día"
            className="flex h-56 items-end gap-2 border-b-2 border-ink"
          >
            {days.map((day) => (
              <div
                key={day.business_date}
                title={`${dayLabel(day.business_date)}: ${day.total}`}
                className="flex h-full min-w-0 flex-1 flex-col justify-end gap-0.5"
              >
                <i
                  className="block border-2 border-b-0 border-ink bg-ink"
                  style={{ height: `${percent(day.bar_and_table, max)}%` }}
                />
                <i
                  className="block border-2 border-b-0 border-ink bg-naranja"
                  style={{ height: `${percent(day.app, max)}%` }}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-2 [font:var(--text-small)] text-ink-muted">
            {days.map((day) => (
              <span key={day.business_date} className="min-w-0 flex-1 text-center">
                {dayLabel(day.business_date)}
              </span>
            ))}
          </div>
          {best && (
            <p className="[font:var(--text-small)]">{`Mejor día: ${dayLabel(best.business_date)}, ${best.total} pedidos.`}</p>
          )}
        </>
      )}
    </Block>
  )
}

function Bar({ label, value, width }: { label: string; value: string; width: number }) {
  return (
    <div className="grid grid-cols-[8rem_1fr_4rem] items-center gap-3 [font:var(--text-small)]">
      <span className="min-w-0 font-bold">{label}</span>
      <span className={TRACK}>
        <i className="block h-full bg-ink" style={{ width: `${width}%` }} />
      </span>
      <span className="text-right tabular-nums">{value}</span>
    </div>
  )
}

/** Share of the orders that came from the app, the bar and table, and WhatsApp. */
export function ChannelCard({ days }: { days: DayOrders[] }) {
  const channels = [
    { label: 'App', count: sum(days, (day) => day.app) },
    { label: 'Barra y mesa', count: sum(days, (day) => day.bar_and_table) },
    { label: 'WhatsApp', count: sum(days, (day) => day.whatsapp ?? 0) },
  ]
  const total = sum(channels, (channel) => channel.count)
  return (
    <Block id="canal" title="Por canal">
      {total === 0 ? (
        <p>{EMPTY}</p>
      ) : (
        channels.map((channel) => {
          const share = percent(channel.count, total)
          return (
            <Bar key={channel.label} label={channel.label} value={`${share} %`} width={share} />
          )
        })
      )}
    </Block>
  )
}

/** Orders per hour of the day, from the first busy hour to the last. */
export function HoursCard({ hours }: { hours: HourLoad[] }) {
  const total = sum(hours, (hour) => hour.orders)
  const busy = hours.filter((hour) => hour.orders > 0)
  const peak = busy.reduce((top, hour) => (hour.orders > top.orders ? hour : top), busy[0])
  const shown =
    total === 0
      ? []
      : hours.filter((hour) => hour.hour >= busy[0].hour && hour.hour <= busy[busy.length - 1].hour)
  return (
    <Block id="horas" title="Horas punta">
      {total === 0 ? (
        <p>{EMPTY}</p>
      ) : (
        <>
          <div
            role="img"
            aria-label="Pedidos por hora"
            className="flex h-56 items-end gap-1 border-b-2 border-ink"
          >
            {shown.map((hour) => (
              <div
                key={hour.hour}
                title={`${hour.hour}:00 · ${hour.orders}`}
                className="flex h-full min-w-0 flex-1 flex-col justify-end"
              >
                <i
                  className="block border-2 border-b-0 border-ink bg-naranja"
                  style={{ height: `${percent(hour.orders, peak.orders)}%` }}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-1 [font:var(--text-small)] text-ink-muted">
            {shown.map((hour) => (
              <span key={hour.hour} className="min-w-0 flex-1 text-center">
                {hour.hour}
              </span>
            ))}
          </div>
          <p className="[font:var(--text-small)]">
            {`${peak.hour}:00–${peak.hour + 1}:00 concentra el ${percent(peak.orders, total)} % de los pedidos y ${peak.late} de los ${sum(hours, (hour) => hour.late)} retrasos.`}
          </p>
        </>
      )}
    </Block>
  )
}

/** The dishes with the most units in the period. */
export function TopCard({ products }: { products: ProductSales[] }) {
  const max = Math.max(1, ...products.map((product) => product.qty))
  return (
    <Block id="top" title="Lo más pedido">
      {products.length === 0 ? (
        <p>{EMPTY}</p>
      ) : (
        products.map((product) => (
          <Bar
            key={product.variant_id}
            label={product.name}
            value={String(product.qty)}
            width={percent(product.qty, max)}
          />
        ))
      )}
    </Block>
  )
}

function CompareRow({
  label,
  now,
  before,
  text,
  badUp = false,
}: {
  label: string
  now: string
  before: string
  text: string | null
  badUp?: boolean
}) {
  const bad = badUp ? Boolean(text?.startsWith('+')) : isDown(text)
  return (
    <tr>
      <td className={CELL}>{label}</td>
      <td className={`${CELL} text-right tabular-nums`}>{now}</td>
      <td className={`${CELL} text-right tabular-nums`}>{before}</td>
      <td className={`${CELL} text-right`}>
        <Delta text={text} down={bad} />
      </td>
    </tr>
  )
}

function differenceText(now: number, before: number): string {
  const difference = now - before
  if (difference === 0) return '0'
  return `${difference > 0 ? '+' : '−'}${Math.abs(difference)}`
}

/** The period against the one before it: orders, sales, app orders and cancelled orders. */
export function CompareCard({
  report,
  period,
  previous,
}: {
  report: Report
  period: Period
  previous: Period
}) {
  const { summary: now, previousSummary: before } = report
  const appNow = sum(report.days, (day) => day.app)
  const appBefore = sum(report.previousDays, (day) => day.app)
  return (
    <Block id="comparar" title="Comparar con el periodo anterior">
      <div
        role="region"
        aria-label="Comparar periodos"
        tabIndex={0}
        className="overflow-x-auto border-2 border-ink"
      >
        <table
          aria-label="Comparar periodos"
          className="w-full min-w-[32rem] border-collapse [font:var(--text-small)]"
        >
          <thead>
            <tr>
              <th scope="col" className={HEAD}>
                Métrica
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                {periodText(period)}
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                {periodText(previous)}
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Cambio
              </th>
            </tr>
          </thead>
          <tbody>
            <CompareRow
              label="Pedidos"
              now={String(now.orders)}
              before={String(before.orders)}
              text={changeText(now.orders, before.orders)}
            />
            <CompareRow
              label="Ventas"
              now={euro(now.revenue_cents)}
              before={euro(before.revenue_cents)}
              text={changeText(now.revenue_cents, before.revenue_cents)}
            />
            <CompareRow
              label="Pedidos por la app"
              now={String(appNow)}
              before={String(appBefore)}
              text={changeText(appNow, appBefore)}
            />
            <CompareRow
              label="Cancelados"
              now={String(now.cancelled)}
              before={String(before.cancelled)}
              text={differenceText(now.cancelled, before.cancelled)}
              badUp
            />
          </tbody>
        </table>
      </div>
    </Block>
  )
}
