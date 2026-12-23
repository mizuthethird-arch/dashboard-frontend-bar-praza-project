import { useState, type FormEvent, type ReactNode } from 'react'
import { REPORTS_FORECAST_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { Card, INPUT, LABEL, PRIMARY, useSave } from '../hours/parts'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { shortDay } from './business-date'
import { Loaded } from './Loaded'
import { loadForecast, loadTeams, saveTeams, type Forecast } from './planning-api'
import { ReportsTabs } from './ReportsTabs'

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

function Factors({ forecast: { weather, matches } }: { forecast: Forecast }) {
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
          note={weather ? 'Previsión del tiempo' : 'La previsión no lo tiene en cuenta.'}
        />
        {matches.map((match) => (
          <Factor
            key={match}
            icon={MATCH_ICON}
            title={`Partido: ${match}`}
            note="Calendario de fútbol · borrador en la Agenda"
          />
        ))}
      </ul>
      {matches.length === 0 && (
        <p className="[font:var(--text-small)] text-ink-muted">
          Ningún partido de los equipos que sigue el bar.
        </p>
      )}
    </Block>
  )
}

function PrepList({ forecast: { day, items } }: { forecast: Forecast }) {
  return (
    <Block id="preparar" title={`Lista de preparación · mañana ${shortDay(day)}`}>
      {items.length === 0 ? (
        <p>No hay ventas de ese día en las últimas 8 semanas.</p>
      ) : (
        <DataTable headings={['Plato', 'Previsto']}>
          {items.map((item) => (
            <tr key={item.variant_id}>
              <td className={`${CELL} font-bold`}>{item.name}</td>
              <td className={`${CELL} tabular-nums`}>{`${item.qty} rac.`}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Block>
  )
}

function Tomorrow({ forecast }: { forecast: Forecast }) {
  if (forecast.generated_at === null) {
    return (
      <Block id="preparar" title="Lista de preparación">
        <p>Aún no hay previsión para mañana. Se calcula cada noche a las 04:15.</p>
      </Block>
    )
  }
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[2fr_1fr]">
      <PrepList forecast={forecast} />
      <Factors forecast={forecast} />
    </div>
  )
}

function TeamsForm({ initial }: { initial: string[] }) {
  const [text, setText] = useState(initial.join('\n'))
  const { saving, status, run } = useSave()
  const save = (event: FormEvent) => {
    event.preventDefault()
    const teams = text
      .split('\n')
      .map((team) => team.trim())
      .filter(Boolean)
    void run(async () => setText((await saveTeams(teams)).join('\n')), 'Equipos guardados.')
  }
  return (
    <form onSubmit={save} className="flex max-w-xl flex-col items-start gap-3">
      <p className="[font:var(--text-small)]">
        Cada partido de estos equipos se deja como borrador en la Agenda y sube la previsión de ese
        día.
      </p>
      <label className={`${LABEL} w-full`}>
        Un equipo por línea
        <textarea
          rows={4}
          value={text}
          onChange={(change) => setText(change.target.value)}
          className={`${INPUT} py-2`}
        />
      </label>
      <button type="submit" disabled={saving} className={PRIMARY}>
        Guardar equipos
      </button>
      {status}
    </form>
  )
}

/** "Previsión de demanda": the dishes to prepare for tomorrow and the teams whose matches count. */
export function ForecastPage() {
  return (
    <SectionPage
      route={REPORTS_FORECAST_ROUTE}
      needs="reports.view"
      caption="Informes · mañana"
      title="Previsión de demanda"
    >
      <ReportsTabs current={REPORTS_FORECAST_ROUTE} />
      <Loaded title="Lista de preparación" load={loadForecast}>
        {(forecast) => <Tomorrow forecast={forecast} />}
      </Loaded>
      <Card
        id="equipos"
        title="Equipos que seguir"
        load={loadTeams}
        forbidden="No tienes permiso para elegir los equipos."
      >
        {(teams) => <TeamsForm initial={teams} />}
      </Card>
    </SectionPage>
  )
}
