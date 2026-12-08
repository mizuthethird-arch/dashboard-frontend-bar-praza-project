import { useState } from 'react'
import { loadZones, saveZones, type Table, type Zone } from './hours-api'
import { Card, CHECK, INPUT, PRIMARY, SECONDARY, useSave } from './parts'

const NEW_TABLE: Table = { label: '', seats: null, is_active: true }

function problemOf(zones: Zone[]): string {
  const tables = zones.flatMap((zone) => zone.tables)
  if (zones.some((zone) => !zone.name.trim()) || tables.some((table) => !table.label.trim())) {
    return 'Las zonas y las mesas necesitan un nombre.'
  }
  const labels = new Set(tables.map((table) => table.label.toLowerCase()))
  return labels.size === tables.length ? '' : 'El nombre de una mesa no se puede repetir.'
}

function TableRow({
  table,
  where,
  number,
  onChange,
  onRemove,
}: {
  table: Table
  where: string
  number: number
  onChange: (next: Partial<Table>) => void
  /** Absent for a person who may not edit the floor. */
  onRemove?: () => void
}) {
  const which = `mesa ${number} de ${where}`
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <input
        aria-label={`Mesa ${number} de ${where}`}
        value={table.label}
        maxLength={20}
        onChange={(event) => onChange({ label: event.target.value })}
        className={INPUT}
      />
      <input
        type="number"
        min={1}
        max={100}
        placeholder="Plazas"
        aria-label={`Plazas de la ${which}`}
        value={table.seats ?? ''}
        onChange={(event) => onChange({ seats: Number(event.target.value) || null })}
        className={INPUT}
      />
      <label className={CHECK}>
        <input
          type="checkbox"
          aria-label={`Mesa ${number} de ${where} en uso`}
          checked={table.is_active}
          onChange={(event) => onChange({ is_active: event.target.checked })}
        />
        En uso
      </label>
      {onRemove && (
        <button
          type="button"
          aria-label={`Quitar ${which}`}
          onClick={onRemove}
          className={SECONDARY}
        >
          Quitar
        </button>
      )}
    </div>
  )
}

function Floor({
  initial,
  canEdit,
  reload,
}: {
  initial: Zone[]
  canEdit: boolean
  reload: () => void
}) {
  const [zones, setZones] = useState(initial)
  const { saving, status, run, refuse } = useSave()

  const changeZone = (index: number, next: Partial<Zone>) =>
    setZones(zones.map((zone, at) => (at === index ? { ...zone, ...next } : zone)))

  const save = () => {
    const problem = problemOf(zones)
    if (problem) return refuse(problem)
    void run(async () => {
      await saveZones(zones)
      reload()
    }, 'Mesas guardadas.')
  }

  return (
    <>
      {zones.length === 0 && <p>Todavía no hay zonas.</p>}
      <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-5">
        {zones.map((zone, zoneIndex) => {
          const where = `la zona ${zoneIndex + 1}`
          return (
            <div
              key={zone.id ?? zoneIndex}
              className="flex flex-col gap-3 border-b border-ink pb-4"
            >
              <input
                aria-label={`Nombre de ${where}`}
                value={zone.name}
                maxLength={40}
                onChange={(event) => changeZone(zoneIndex, { name: event.target.value })}
                className={INPUT}
              />
              {zone.tables.map((table, index) => (
                <TableRow
                  key={table.id ?? index}
                  table={table}
                  where={where}
                  number={index + 1}
                  onChange={(next) =>
                    changeZone(zoneIndex, {
                      tables: zone.tables.map((old, at) =>
                        at === index ? { ...old, ...next } : old,
                      ),
                    })
                  }
                  onRemove={
                    canEdit
                      ? () =>
                          changeZone(zoneIndex, {
                            tables: zone.tables.filter((_, at) => at !== index),
                          })
                      : undefined
                  }
                />
              ))}
              {canEdit && (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    aria-label={`Añadir mesa a ${where}`}
                    onClick={() => changeZone(zoneIndex, { tables: [...zone.tables, NEW_TABLE] })}
                    className={SECONDARY}
                  >
                    Añadir mesa
                  </button>
                  <button
                    type="button"
                    aria-label={`Quitar zona ${zoneIndex + 1}`}
                    onClick={() => setZones(zones.filter((_, at) => at !== zoneIndex))}
                    className={SECONDARY}
                  >
                    Quitar zona
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </fieldset>
      {status}
      {canEdit && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setZones([...zones, { name: '', tables: [] }])}
            className={SECONDARY}
          >
            Añadir zona
          </button>
          <button type="button" disabled={saving} onClick={save} className={PRIMARY}>
            Guardar mesas
          </button>
        </div>
      )}
    </>
  )
}

export function TablesCard({ canEdit }: { canEdit: boolean }) {
  return (
    <Card
      id="mesas"
      title="Mesas y zonas"
      load={loadZones}
      forbidden="No tienes permiso para ver las mesas."
    >
      {(zones, resource) => (
        <Floor
          key={zones.map((zone) => zone.id).join()}
          initial={zones}
          canEdit={canEdit}
          reload={resource.reload}
        />
      )}
    </Card>
  )
}
