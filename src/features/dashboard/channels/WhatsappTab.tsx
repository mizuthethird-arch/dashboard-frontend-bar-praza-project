import { useState } from 'react'
import { whenText } from '../bar/audit-format'
import { Card, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { closeThread, loadThreads, type Thread } from './channels-api'

function Threads({ initial }: { initial: Thread[] }) {
  const [threads, setThreads] = useState(initial)
  const { saving, status, run } = useSave()

  const close = (id: string) =>
    void run(async () => {
      await closeThread(id)
      setThreads(
        threads.map((thread) => (thread.id === id ? { ...thread, status: 'closed' } : thread)),
      )
    }, 'Conversación cerrada.')

  if (threads.length === 0) return <p>Todavía no ha escrito nadie.</p>
  return (
    <>
      {status}
      <DataTable headings={['Cliente', 'Último mensaje', 'Hora', 'Pedido', 'Estado', 'Acciones']}>
        {threads.map((thread) => (
          <tr key={thread.id}>
            <td className={`${CELL} whitespace-nowrap`}>··· {thread.phone_hint}</td>
            <td className={CELL}>«{thread.last_message}»</td>
            <td className={`${CELL} whitespace-nowrap`}>{whenText(thread.last_message_at)}</td>
            <td className={CELL}>{thread.order_number ? `#${thread.order_number}` : '—'}</td>
            <td className={CELL}>{thread.status === 'open' ? 'Sin responder' : 'Cerrada'}</td>
            <td className={CELL}>
              {thread.status === 'open' && (
                <button
                  type="button"
                  aria-label={`Cerrar la conversación de ··· ${thread.phone_hint}`}
                  disabled={saving}
                  onClick={() => close(thread.id)}
                  className={SECONDARY}
                >
                  Cerrar
                </button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
    </>
  )
}

/** "WhatsApp": who wrote to the bar and the order of each one. */
export function WhatsappTab() {
  return (
    <Card
      id="whatsapp"
      title="Conversaciones"
      load={loadThreads}
      forbidden="No tienes permiso para ver las conversaciones."
    >
      {(threads) => (
        <>
          <p className="[font:var(--text-small)]">
            Quien escribe al bar por WhatsApp recibe ahí la confirmación y el aviso de «listo». Con
            BAJA deja de recibirlos. Se responde desde la app de WhatsApp del bar.
          </p>
          <div className="flex">
            <a
              href="https://web.whatsapp.com/"
              target="_blank"
              rel="noreferrer"
              className={SECONDARY}
            >
              Abrir en WhatsApp
            </a>
          </div>
          <Threads initial={threads} />
        </>
      )}
    </Card>
  )
}
