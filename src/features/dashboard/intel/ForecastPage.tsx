import { useContext, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE, REPORTS_FORECAST_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { hourMinute } from '../format'
import { SECONDARY, useSave } from '../hours/parts'
import { NoticeToast } from '../NoticeToast'
import { shortDay } from '../reports/business-date'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { quantityText } from '../stock/quantity'
import { useResource } from '../use-resource'
import {
  loadForecast,
  recalculateForecast,
  type Forecast,
  type ForecastDay,
  type PrepItem,
} from './forecast-api'
import { IntelTabs } from './IntelTabs'
import { TeamsDialog } from './TeamsDialog'
import { weekNumber } from './week-number'

const WEATHER_ICON = (
  <path d="M12 2v2M4.9 4.9l1.4 1.4M20 12h2M19.1 4.9l-1.4 1.4M16 12.6a4 4 0 0 0-6-4.3M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" />
)
const MATCH_ICON = (
  <>
    <circle cx="12" cy="12" r="10" />
    <path d="m12 7 4 3-1.5 5h-5L8 10ZM12 7V2M16 10l5-1M14.5 15l2.5 4.5M9.5 15 7 19.5M8 10 3 9" />
  </>
)

function Factor({ icon, title, note }: { icon: ReactNode; title: string; note: string }) {
  return (
    <li className="flex items-center gap-3">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="size-6 flex-none"
      >
        {icon}
      </svg>
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        <p className="[font:var(--text-small)] text-ink-muted">{note}</p>
      </div>
    </li>
  )
}

const madridDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' })

const weekday = (date: string) => shortDay(date).split(' ')[0]

function WeekChart({ week }: { week: ForecastDay[] }) {
  const peak = Math.max(...week.map(({ qty }) => qty))
  return (
    <Block id="semana" title={`Raciones previstas · semana ${weekNumber(week[0].day)}`}>
      <ol className="flex gap-1.5">
        {week.map(({ day, qty, matches }) => {
          const isPeak = qty > 0 && qty === peak
          return (
            <li key={day} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
              <span className="flex h-40 w-full flex-col justify-end">
                <span className="[font:var(--text-small)] tabular-nums">{qty}</span>
                <span
                  aria-hidden="true"
                  className={`block w-full ${isPeak ? 'border-2 border-ink bg-naranja' : 'bg-ink'}`}
                  style={{ height: `${peak ? (qty / peak) * 85 : 0}%` }}
                />
              </span>
              <span className="[font:var(--text-small)] break-words">
                {weekday(day)}
                {matches.length > 0 && (
                  <span className="block sm:inline">
                    <span className="hidden sm:inline"> · </span>partido
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="[font:var(--text-small)] text-ink-muted">
        Barra naranja: pico previsto. Incluye tiempo y partidos del calendario.
      </p>
    </Block>
  )
}

function Factors({
  tomorrow,
  onTeams,
}: {
  tomorrow: ForecastDay | undefined
  onTeams: (() => void) | null
}) {
  const weather = tomorrow?.weather ?? null
  const matches = tomorrow?.matches ?? []
  return (
    <Block id="factores" title="Factores">
      <ul className="flex flex-col gap-3">
        <Factor
          icon={WEATHER_ICON}
          title={
            weather
              ? `Lluvia ${weather.rain_probability} % · de ${weather.temp_min_c} a ${weather.temp_max_c} °C`
              : 'Sin datos del tiempo'
          }
          note={
            weather ? 'Previsión del tiempo para mañana' : 'La previsión no lo tiene en cuenta.'
          }
        />
        {matches.map((match) => (
          <Factor
            key={match}
            icon={MATCH_ICON}
            title={`Partido: ${match}`}
            note="Calendario de fútbol · mañana"
          />
        ))}
      </ul>
      {matches.length === 0 && (
        <p className="[font:var(--text-small)] text-ink-muted">
          Mañana no juega ningún equipo de los que sigue el bar.
        </p>
      )}
      {onTeams && (
        <button type="button" onClick={onTeams} className={SECONDARY}>
          Equipos que seguir
        </button>
      )}
    </Block>
  )
}

function PrepRow({ item }: { item: PrepItem }) {
  const { missing } = item
  return (
    <tr>
      <td className={`${CELL} font-bold`}>{item.name}</td>
      <td className={`${CELL} tabular-nums`}>{`${item.qty} rac.`}</td>
      <td className={`${CELL} tabular-nums`}>{`${item.high_qty} rac.`}</td>
      <td className={`${CELL} tabular-nums`}>
        {item.stock_qty === null ? '—' : `${item.stock_qty} rac.`}
      </td>
      <td className={`${CELL} ${missing ? 'font-bold text-vino' : ''}`}>
        {missing
          ? `Faltan ${quantityText(missing.quantity_milli, missing.unit)} de ${missing.name}`
          : '—'}
      </td>
    </tr>
  )
}

function PrepList({ day, items }: Pick<Forecast, 'day' | 'items'>) {
  return (
    <Block id="preparar" title={`Lista de preparación · mañana ${shortDay(day)}`}>
      {items.length === 0 ? (
        <p>No hay ventas de ese día en las últimas 8 semanas.</p>
      ) : (
        <DataTable headings={['Plato', 'Previsto', 'Alto (p90)', 'Stock para', 'Sugerencia']}>
          {items.map((item) => (
            <PrepRow key={item.variant_id} item={item} />
          ))}
        </DataTable>
      )}
    </Block>
  )
}

/** "Previsión de demanda": the portions of the week, what moves them, and what to prepare for tomorrow. */
export function ForecastPage() {
  const { api } = useContext(DashboardServices)
  const me = useResource(() => api.me())
  const forecast = useResource(loadForecast)
  const [choosingTeams, setChoosingTeams] = useState(false)
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(null)
  const { saving, status, run } = useSave()
  const { data } = forecast
  const canFollow = me.data?.permissions.includes('content.manage') ?? false
  const openTeams = canFollow ? () => setChoosingTeams(true) : null

  const recalculate = () => {
    setNotice({ title: 'Recalculando previsión', text: 'Tardará unos segundos.' })
    void run(async () => {
      forecast.update(await recalculateForecast())
    }, 'Previsión recalculada.').finally(() => setNotice(null))
  }

  if (forecast.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  return (
    <SectionPage
      route={REPORTS_FORECAST_ROUTE}
      needs="reports.view"
      caption={
        data?.generated_at
          ? `Inteligencia · actualizado ${shortDay(madridDay(data.generated_at))} ${hourMinute(data.generated_at)}`
          : 'Inteligencia'
      }
      title="Previsión de demanda"
      tabs={<IntelTabs current={REPORTS_FORECAST_ROUTE} />}
      action={
        data && (
          <button type="button" disabled={saving} onClick={recalculate} className={SECONDARY}>
            Recalcular
          </button>
        )
      }
    >
      {status}
      {data ? (
        <>
          <div className="grid items-start gap-6 xl:grid-cols-[2fr_1fr]">
            {data.week.length > 0 ? (
              <WeekChart week={data.week} />
            ) : (
              <Block id="semana" title="Raciones previstas">
                <p>Aún no hay previsión para mañana. Se calcula cada noche a las 04:15.</p>
              </Block>
            )}
            <Factors tomorrow={data.week.find(({ day }) => day === data.day)} onTeams={openTeams} />
          </div>
          {data.generated_at !== null && <PrepList day={data.day} items={data.items} />}
        </>
      ) : (
        <Block id="cargando" title="Raciones previstas" busy={forecast.loading}>
          {forecast.error ? (
            <BlockFailure
              error={forecast.error}
              forbidden="No tienes permiso para ver la previsión."
              onRetry={forecast.reload}
            />
          ) : (
            <Skeleton lines={4} />
          )}
        </Block>
      )}
      {choosingTeams && (
        <TeamsDialog
          onClose={() => setChoosingTeams(false)}
          onSaved={() => {
            setChoosingTeams(false)
            setNotice({
              title: 'Equipos guardados',
              text: 'Pulsa Recalcular para tenerlos en cuenta ya.',
            })
          }}
        />
      )}
      {notice && <NoticeToast {...notice} onClose={() => setNotice(null)} />}
    </SectionPage>
  )
}
