import { useState, type FormEvent } from 'react'
import { REPORTS_FORECAST_ROUTE } from '../../auth/routes'
import { Card, INPUT, LABEL, PRIMARY, useSave } from '../hours/parts'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { shortDay } from './business-date'
import { loadForecast, loadTeams, saveTeams, type Forecast } from './planning-api'
import { ReportsTabs } from './ReportsTabs'

function PrepList({ forecast }: { forecast: Forecast }) {
  const { day, weather, matches, items } = forecast
  if (forecast.generated_at === null) {
    return <p>Aún no hay previsión para mañana. Se calcula cada noche a las 04:15.</p>
  }
  return (
    <>
      <ul className="flex flex-col gap-1">
        <li className="font-bold">{shortDay(day)}</li>
        <li>
          {weather
            ? `Lluvia ${weather.rain_probability} % · de ${weather.temp_min_c} a ${weather.temp_max_c} °C`
            : 'Sin datos del tiempo: la previsión no lo tiene en cuenta.'}
        </li>
        {matches.map((match) => (
          <li key={match}>{`Partido: ${match}`}</li>
        ))}
      </ul>
      {items.length === 0 ? (
        <p>No hay ventas de ese día en las últimas 8 semanas.</p>
      ) : (
        <DataTable headings={['Plato', 'Raciones a preparar']}>
          {items.map((item) => (
            <tr key={item.variant_id}>
              <td className={`${CELL} font-bold`}>{item.name}</td>
              <td className={`${CELL} tabular-nums`}>{item.qty}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </>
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

/** "Previsión": the dishes to prepare for tomorrow and the teams whose matches count. */
export function ForecastPage() {
  return (
    <SectionPage
      route={REPORTS_FORECAST_ROUTE}
      needs="reports.view"
      caption="Informes · mañana"
      title="Previsión"
    >
      <ReportsTabs current={REPORTS_FORECAST_ROUTE} />
      <Card
        id="preparar"
        title="Qué preparar"
        load={loadForecast}
        forbidden="No tienes permiso para ver los informes."
      >
        {(forecast) => <PrepList forecast={forecast} />}
      </Card>
      <Card
        id="equipos"
        title="Equipos que sigue el bar"
        load={loadTeams}
        forbidden="No tienes permiso para elegir los equipos."
      >
        {(teams) => <TeamsForm initial={teams} />}
      </Card>
    </SectionPage>
  )
}
