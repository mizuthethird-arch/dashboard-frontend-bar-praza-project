import { useRef, useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY } from '../hours/parts'
import { failureText, isExpired, refusalText } from './messages'
import { openTicket, type NewTicket, type TableOption, type Ticket } from './take-order-api'

const CHANNELS = [
  { value: 'table', label: 'Mesa' },
  { value: 'bar', label: 'Barra' },
  { value: 'phone', label: 'Teléfono' },
] as const

/** Opens a table, bar or phone ticket. A retry after a lost connection reuses the same key. */
export function NewTicketForm({
  tables,
  tablesFailed,
  onOpened,
  onExpired,
}: {
  tables: TableOption[]
  tablesFailed: boolean
  onOpened: (ticket: Ticket) => void
  onExpired: () => void
}) {
  const [channel, setChannel] = useState<Ticket['channel']>('table')
  const [tableId, setTableId] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const key = useRef<string | null>(null)

  const change = (action: () => void) => {
    key.current = null
    setMessage('')
    action()
  }

  const request = (): NewTicket | string => {
    if (channel === 'table') return tableId ? { channel, table_id: tableId } : 'Elige una mesa.'
    if (channel === 'phone') {
      const customer = name.trim()
      return customer ? { channel, customer_name: customer } : 'Escribe el nombre del cliente.'
    }
    return { channel }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const input = request()
    if (typeof input === 'string') return setMessage(input)
    key.current ??= crypto.randomUUID()
    setBusy(true)
    setMessage('')
    try {
      const result = await openTicket(input, key.current)
      key.current = null
      if (result.kind === 'ok') onOpened(result.ticket)
      else setMessage(refusalText(result.code))
    } catch (error) {
      if (isExpired(error)) onExpired()
      else setMessage(failureText(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div role="group" aria-label="Tipo de pedido" className="flex border-2 border-ink">
        {CHANNELS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === channel}
            onClick={() => change(() => setChannel(option.value))}
            className={`min-h-14 flex-1 px-3 font-semibold ${
              option.value === channel ? 'bg-ink text-paper' : 'bg-paper text-ink'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {channel === 'table' && (
        <label className={LABEL}>
          Mesa
          <select
            value={tableId}
            onChange={(next) => change(() => setTableId(next.target.value))}
            className={INPUT}
          >
            <option value="">Elige una mesa</option>
            {tables.map((table) => (
              <option key={table.id} value={table.id}>
                {`${table.zone} · ${table.label}`}
              </option>
            ))}
          </select>
        </label>
      )}
      {channel === 'table' && tablesFailed && (
        <p role="alert" className="font-bold text-vino">
          No se pudieron cargar las mesas.
        </p>
      )}
      {channel === 'phone' && (
        <label className={LABEL}>
          Nombre del cliente
          <input
            value={name}
            maxLength={80}
            onChange={(next) => change(() => setName(next.target.value))}
            className={INPUT}
          />
        </label>
      )}
      {message && (
        <p role="alert" className="font-bold text-vino">
          {message}
        </p>
      )}
      <button type="submit" disabled={busy} className={PRIMARY}>
        Abrir cuenta
      </button>
    </form>
  )
}
