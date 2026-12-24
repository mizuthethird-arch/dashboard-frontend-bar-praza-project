import { useContext, useEffect, useState } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { TABLES_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { loadZones, type Table, type Zone } from '../hours/hours-api'
import { Card, SECONDARY, useSave } from '../hours/parts'
import { ReservationTabs } from '../reservations/ReservationTabs'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { NewQrDialog } from './NewQrDialog'
import { QrSheet } from './QrSheet'
import { createTableQr, type TableQr } from './tables-api'

type SavedTable = Table & { id: string }

const inUse = (table: Table): table is SavedTable => table.is_active && table.id !== undefined
const count = (total: number, one: string) => `${total} ${one}${total === 1 ? '' : 's'}`

function dialogTitle(tables: SavedTable[]): string {
  return tables.length === 1
    ? `¿Cambiar el QR de la mesa ${tables[0].label}?`
    : `¿Crear códigos nuevos para las ${tables.length} mesas?`
}

/** The zones with their tables, and the codes created since the page was opened, printed once made. */
function Floor({ zones }: { zones: Zone[] }) {
  const { saving, status, run, refuse } = useSave()
  const [asking, setAsking] = useState<SavedTable[]>([])
  const [codes, setCodes] = useState<TableQr[]>([])
  const [sheetsMade, setSheetsMade] = useState(0)
  const tables = zones.flatMap((zone) => zone.tables)
  const active = tables.filter(inUse)

  useEffect(() => {
    if (sheetsMade > 0) window.print()
  }, [sheetsMade])

  const createAll = async () => {
    setCodes([])
    for (const table of asking) {
      try {
        const code = await createTableQr(table.id)
        setCodes((made) => [...made, code])
      } catch (error) {
        const { kind, message } = error as ApiError
        if (kind === 'unauthorized') throw error
        refuse(`No se pudo crear el código de la mesa ${table.label}. ${message}`)
        return
      }
    }
    setSheetsMade((made) => made + 1)
  }

  const confirm = async () => {
    await run(createAll)
    setAsking([])
  }

  if (zones.length === 0) return <p>Todavía no hay zonas.</p>
  return (
    <>
      <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
        {`${count(zones.length, 'zona')} · ${count(tables.length, 'mesa')}`}
      </p>
      {active.length > 0 && (
        <button
          type="button"
          onClick={() => setAsking(active)}
          className={`${SECONDARY} self-start`}
        >
          Crear e imprimir hoja de QR
        </button>
      )}
      {status}
      {!saving && codes.length > 0 && <QrSheet codes={codes} />}
      {zones.map((zone) => (
        <section key={zone.id} className="flex flex-col gap-2">
          <h3 className="[font:var(--text-subheading)]">{zone.name}</h3>
          <ul className="flex flex-col">
            {zone.tables.map((table) => (
              <li
                key={table.id}
                className="flex min-h-13 flex-wrap items-center justify-between gap-3 border-b border-ink py-2"
              >
                <span className="[font:var(--text-body)]">{`Mesa ${table.label}`}</span>
                {inUse(table) ? (
                  <button
                    type="button"
                    aria-label={`Cambiar e imprimir el QR de la mesa ${table.label}`}
                    onClick={() => setAsking([table])}
                    className={SECONDARY}
                  >
                    Cambiar e imprimir QR
                  </button>
                ) : (
                  <span className="[font:var(--text-small)] text-ink-muted">Sin usar</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {asking.length > 0 && (
        <NewQrDialog
          title={dialogTitle(asking)}
          confirm={asking.length === 1 ? 'Cambiar e imprimir' : 'Crear e imprimir'}
          busy={saving}
          onConfirm={() => void confirm()}
          onClose={() => setAsking([])}
        />
      )}
    </>
  )
}

/** "Mesas y QR": creates the QR that guests scan to order from their table. */
export function TablesPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())

  return (
    <StaffShell current={TABLES_ROUTE} me={me} compact={compact} needs="settings.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <ReservationTabs current={TABLES_ROUTE} />
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            El bar
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Mesas y QR
          </h1>
        </div>
        <Card
          id="tables-qr"
          title="Códigos QR"
          load={loadZones}
          forbidden="No tienes permiso para ver las mesas."
        >
          {(zones) => <Floor zones={zones} />}
        </Card>
      </main>
    </StaffShell>
  )
}
