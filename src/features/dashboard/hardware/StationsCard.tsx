import { useState } from 'react'
import { loadCarta, type Carta } from '../../catalog/carta-api'
import { Block } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { loadStations, saveStations, type Station, type Stations } from '../kitchen/kitchen-api'
import { Loaded } from '../Loaded'
import { useResource } from '../use-resource'
import { commonStation, sendTo, stationOf, stationsProblem } from './routing'

const DIFFERENT = 'different'

function StationSelect({
  label,
  value,
  stations,
  onChange,
}: {
  label: string
  /** Undefined when the products of the group go to different stations. */
  value: string | undefined
  stations: Station[]
  onChange: (stationId: string) => void
}) {
  return (
    <label className={LABEL}>
      {label}
      <select
        value={value ?? DIFFERENT}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT}
      >
        {value === undefined && (
          <option value={DIFFERENT} disabled>
            Según el plato
          </option>
        )}
        <option value="">Sin estación (todas las pantallas)</option>
        {stations.map((station) => (
          <option key={station.id} value={station.id}>
            {station.name || 'Estación sin nombre'}
          </option>
        ))}
      </select>
    </label>
  )
}

function StationsForm({ saved, carta }: { saved: Stations; carta: Carta }) {
  const [stations, setStations] = useState(saved.stations)
  const [routes, setRoutes] = useState(saved.routes)
  const { saving, status, run, refuse } = useSave()

  const change = (id: string, next: Partial<Station>) =>
    setStations(stations.map((station) => (station.id === id ? { ...station, ...next } : station)))
  const remove = (id: string) => {
    setStations(stations.filter((station) => station.id !== id))
    setRoutes(routes.filter((route) => route.station_id !== id))
  }
  const save = () => {
    const problem = stationsProblem(stations)
    if (problem) return refuse(problem)
    void run(async () => {
      const next = await saveStations({
        stations: stations.map((station) => ({ ...station, name: station.name.trim() })),
        routes,
      })
      setStations(next.stations)
      setRoutes(next.routes)
    }, 'Estaciones y enrutado guardados.')
  }

  return (
    <>
      <ul className="flex flex-col gap-3">
        {stations.map((station, index) => (
          <li key={station.id} className="flex flex-wrap items-end gap-3">
            <label className={LABEL}>
              {`Estación ${index + 1}`}
              <input
                value={station.name}
                maxLength={40}
                onChange={(event) => change(station.id, { name: event.target.value })}
                className={INPUT}
              />
            </label>
            <label className={LABEL}>
              Tipo
              <select
                value={station.kind}
                onChange={(event) =>
                  change(station.id, { kind: event.target.value as Station['kind'] })
                }
                className={INPUT}
              >
                <option value="kitchen">Cocina</option>
                <option value="bar">Barra</option>
              </select>
            </label>
            <button
              type="button"
              aria-label={`Quitar la estación ${station.name || index + 1}`}
              onClick={() => remove(station.id)}
              className={SECONDARY}
            >
              Quitar
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() =>
          setStations([...stations, { id: crypto.randomUUID(), name: '', kind: 'kitchen' }])
        }
        className={`${SECONDARY} self-start`}
      >
        Añadir estación
      </button>
      <h3 className="[font:var(--text-subheading)]">Enrutado por categoría</h3>
      {carta.categories.map((category) => {
        const dishes = carta.items.filter((dish) => dish.category === category.slug)
        const ids = dishes.map((dish) => dish.id)
        if (dishes.length === 0) return null
        return (
          <div key={category.id} className="flex flex-col gap-2 border-b border-ink pb-3">
            <StationSelect
              label={category.name}
              value={commonStation(routes, ids)}
              stations={stations}
              onChange={(stationId) => setRoutes(sendTo(routes, ids, stationId))}
            />
            <details>
              <summary className="min-h-11 cursor-pointer py-2 [font:var(--text-small)] underline">
                {`Cambiar plato a plato (${dishes.length})`}
              </summary>
              <div className="grid gap-3 sm:grid-cols-2">
                {dishes.map((dish) => (
                  <StationSelect
                    key={dish.id}
                    label={dish.name}
                    value={stationOf(routes, dish.id)}
                    stations={stations}
                    onChange={(stationId) => setRoutes(sendTo(routes, [dish.id], stationId))}
                  />
                ))}
              </div>
            </details>
          </div>
        )
      })}
      {status}
      <button type="button" disabled={saving} onClick={save} className={`${PRIMARY} self-start`}>
        Guardar enrutado
      </button>
    </>
  )
}

/** The stations of the kitchen display, and the station that prepares each dish. */
export function StationsCard() {
  const resource = useResource(async () => {
    const [saved, carta] = await Promise.all([loadStations(), loadCarta()])
    return { saved, carta }
  })
  return (
    <Block id="stations" title="Estaciones de la pantalla de cocina" busy={resource.loading}>
      <Loaded resource={resource} forbidden="No tienes permiso para ver las estaciones.">
        {({ saved, carta }) => <StationsForm saved={saved} carta={carta} />}
      </Loaded>
    </Block>
  )
}
