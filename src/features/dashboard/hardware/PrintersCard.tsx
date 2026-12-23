import { useState, type FormEvent } from 'react'
import { Block } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { Loaded } from '../Loaded'
import { CELL, Table } from '../Table'
import { TeamDialog } from '../team/TeamDialog'
import { useLiveResource } from '../use-live-resource'
import { addPrinter, loadPrinters, removePrinter, type Printer } from './printers-api'

const PLACES = [
  { value: 'kitchen', label: 'Cocina' },
  { value: 'bar', label: 'Barra' },
]
const FAULTS: Record<string, string> = {
  paper_out: 'Sin papel',
  printer_offline: 'Sin conexión',
  printer_error: 'Con un fallo',
  bridge_offline: 'Puente sin conexión',
}

const placeOf = (station: string) => PLACES.find(({ value }) => value === station)?.label ?? station

function stateOf(printer: Printer): string {
  if (printer.error) return FAULTS[printer.error] ?? 'Con un fallo'
  return printer.bridge_online ? 'Lista' : 'Puente sin conexión'
}

function AddDialog({ onAdded, onClose }: { onAdded: () => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [station, setStation] = useState('kitchen')
  const [token, setToken] = useState('')
  const { saving, status, run, refuse } = useSave()

  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return refuse('Escribe un nombre para la impresora.')
    void run(async () => {
      setToken((await addPrinter(name.trim(), station)).token)
      onAdded()
    })
  }

  return (
    <TeamDialog label="Añadir impresora" onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">Añadir impresora</h2>
      {token ? (
        <>
          <p>Copia esta clave en el puente de impresión. Solo se muestra ahora.</p>
          <code className="border-2 border-ink bg-paper-deep p-3 [overflow-wrap:anywhere]">
            {token}
          </code>
          <button type="button" onClick={onClose} className={`${PRIMARY} self-end`}>
            Ya la he copiado
          </button>
        </>
      ) : (
        <form onSubmit={add} noValidate className="flex flex-col gap-4">
          <label className={LABEL}>
            Nombre
            <input
              value={name}
              maxLength={40}
              onChange={(event) => setName(event.target.value)}
              className={INPUT}
            />
          </label>
          <label className={LABEL}>
            Dónde imprime
            <select
              value={station}
              onChange={(event) => setStation(event.target.value)}
              className={INPUT}
            >
              {PLACES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {status}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={onClose} className={SECONDARY}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={PRIMARY}>
              Añadir impresora
            </button>
          </div>
        </form>
      )}
    </TeamDialog>
  )
}

function RemoveDialog({
  printer,
  onRemoved,
  onClose,
}: {
  printer: Printer
  onRemoved: () => void
  onClose: () => void
}) {
  const { saving, status, run } = useSave()
  const question = `¿Quitar la impresora «${printer.name}»?`
  const remove = () =>
    run(async () => {
      await removePrinter(printer.id)
      onRemoved()
    })
  return (
    <TeamDialog label={question} onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">{question}</h2>
      <p>Su clave deja de funcionar al momento y sus comandas pendientes no se imprimirán.</p>
      {status}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cancelar
        </button>
        <button type="button" disabled={saving} onClick={() => void remove()} className={PRIMARY}>
          Quitar impresora
        </button>
      </div>
    </TeamDialog>
  )
}

/** The printers with their state and the tickets that wait in each. */
export function PrintersCard() {
  const printers = useLiveResource(loadPrinters)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Printer | null>(null)

  return (
    <Block
      id="printers"
      title="Impresoras"
      action={
        <button type="button" onClick={() => setAdding(true)} className={PRIMARY}>
          Añadir impresora
        </button>
      }
    >
      <Loaded resource={printers} forbidden="No tienes permiso para ver las impresoras.">
        {(items) =>
          items.length === 0 ? (
            <p>Todavía no hay impresoras. Añade la primera para imprimir las comandas.</p>
          ) : (
            <Table
              label="Impresoras"
              headings={['Impresora', 'Dónde imprime', 'En cola', 'Estado', '']}
            >
              {items.map((printer) => (
                <tr key={printer.id}>
                  <td className={`${CELL} font-bold`}>{printer.name}</td>
                  <td className={CELL}>{placeOf(printer.station)}</td>
                  <td className={`${CELL} tabular-nums`}>{printer.pending_jobs}</td>
                  <td className={CELL}>{stateOf(printer)}</td>
                  <td className={`${CELL} text-right`}>
                    <button
                      type="button"
                      aria-label={`Quitar ${printer.name}`}
                      onClick={() => setRemoving(printer)}
                      className="min-h-11 border-2 border-ink px-3"
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
          )
        }
      </Loaded>
      {adding && <AddDialog onAdded={printers.reload} onClose={() => setAdding(false)} />}
      {removing && (
        <RemoveDialog
          printer={removing}
          onRemoved={() => {
            setRemoving(null)
            printers.reload()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </Block>
  )
}
