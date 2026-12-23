import { useState, type FormEvent } from 'react'
import { whenText } from '../bar/audit-format'
import { Card, CHECK, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { TeamDialog } from '../team/TeamDialog'
import {
  createWebhook,
  loadDeliveries,
  loadWebhooks,
  resendDelivery,
  rotateSecret,
  switchWebhook,
  type Delivery,
  type Webhook,
} from './channels-api'
import { SecretDialog } from './SecretDialog'

const FORBIDDEN = 'No tienes permiso para gestionar los webhooks.'
const EVENTS = [
  { value: 'order.*', label: 'Pedidos (order.*)' },
  { value: 'menu.*', label: 'Carta (menu.*)' },
]
const STATUS: Record<Webhook['status'], string> = {
  active: 'Activo',
  failing: 'Fallando',
  paused: 'Pausado',
  disabled: 'Apagado por fallos',
}
const DELIVERY_STATUS: Record<Delivery['status'], string> = {
  pending: 'Pendiente',
  delivered: 'Entregado',
  failed: 'Falló',
}

const hostOf = (url: string) => new URL(url).host

type Created = { subscription: Webhook; secret: string }

function NewWebhook({
  onCreated,
  onClose,
}: {
  onCreated: (created: Created) => void
  onClose: () => void
}) {
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState(['order.*'])
  const { saving, status, run, refuse } = useSave()

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!/^https:\/\/\S+$/.test(url)) return refuse('La dirección tiene que empezar por https://')
    if (events.length === 0) return refuse('Elige al menos un tipo de evento.')
    void run(async () => onCreated(await createWebhook({ url, events })))
  }
  const toggle = (value: string) =>
    setEvents(events.includes(value) ? events.filter((item) => item !== value) : [...events, value])

  return (
    <TeamDialog label="Añadir endpoint" onClose={onClose}>
      <form noValidate onSubmit={save} className="flex flex-col gap-4">
        <h2 className="[font:var(--text-heading)]">Añadir endpoint</h2>
        <label className={LABEL}>
          URL (https)
          <input
            type="url"
            value={url}
            maxLength={500}
            onChange={(change) => setUrl(change.target.value)}
            className={INPUT}
          />
        </label>
        <fieldset>
          <legend className="[font:var(--text-small)]">Eventos</legend>
          {EVENTS.map(({ value, label }) => (
            <label key={value} className={CHECK}>
              <input
                type="checkbox"
                checked={events.includes(value)}
                onChange={() => toggle(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {status}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Guardar endpoint
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}

function lastDelivery({ last_status_code: code, last_delivery_at: at }: Webhook): string {
  if (at === null) return '—'
  return `${code ?? 'Sin respuesta'} · ${whenText(at)}`
}

function Webhooks({ initial }: { initial: Webhook[] }) {
  const [webhooks, setWebhooks] = useState(initial)
  const [adding, setAdding] = useState(false)
  const [secret, setSecret] = useState('')
  const { saving, status, run } = useSave()
  const replace = (next: Webhook) =>
    setWebhooks(webhooks.map((item) => (item.id === next.id ? next : item)))

  const rotate = (id: string) =>
    void run(async () => {
      const rotated = await rotateSecret(id)
      replace(rotated.subscription)
      setSecret(rotated.secret)
    })
  const turn = ({ id }: Webhook, active: boolean) =>
    void run(async () => replace(await switchWebhook(id, active)))

  return (
    <>
      <div>
        <button type="button" onClick={() => setAdding(true)} className={PRIMARY}>
          Añadir endpoint
        </button>
      </div>
      {status}
      {webhooks.length === 0 ? (
        <p>Todavía no hay endpoints.</p>
      ) : (
        <DataTable headings={['URL', 'Eventos', 'Estado', 'Último envío', 'Acciones']}>
          {webhooks.map((webhook) => {
            const isOn = webhook.status === 'active' || webhook.status === 'failing'
            const host = hostOf(webhook.url)
            return (
              <tr key={webhook.id}>
                <td className={`${CELL} break-all`}>{webhook.url}</td>
                <td className={CELL}>{webhook.events.join(' ')}</td>
                <td className={CELL}>{STATUS[webhook.status]}</td>
                <td className={CELL}>{lastDelivery(webhook)}</td>
                <td className={CELL}>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-label={`Rotar secreto de ${host}`}
                      disabled={saving}
                      onClick={() => rotate(webhook.id)}
                      className={SECONDARY}
                    >
                      Rotar secreto
                    </button>
                    <button
                      type="button"
                      aria-label={`${isOn ? 'Pausar' : 'Activar'} ${host}`}
                      disabled={saving}
                      onClick={() => turn(webhook, !isOn)}
                      className={SECONDARY}
                    >
                      {isOn ? 'Pausar' : 'Activar'}
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </DataTable>
      )}
      {adding && (
        <NewWebhook
          onClose={() => setAdding(false)}
          onCreated={(created) => {
            setAdding(false)
            setWebhooks([...webhooks, created.subscription])
            setSecret(created.secret)
          }}
        />
      )}
      {secret && (
        <SecretDialog
          title="Secreto de firma"
          warning="Es la única vez que verás este secreto. Con él se comprueba la firma de cada envío."
          secret={secret}
          onDone={() => setSecret('')}
        />
      )}
    </>
  )
}

function Deliveries({ initial }: { initial: Delivery[] }) {
  const [deliveries, setDeliveries] = useState(initial)
  const { saving, status, run } = useSave()
  const resend = (id: string) =>
    void run(async () => {
      await resendDelivery(id)
      setDeliveries(
        deliveries.map((item) => (item.id === id ? { ...item, status: 'pending' } : item)),
      )
    }, 'Se envía otra vez en unos segundos.')

  if (deliveries.length === 0) return <p>Todavía no se ha enviado nada.</p>
  return (
    <>
      {status}
      <DataTable headings={['Hora', 'Evento', 'Endpoint', 'Intento', 'Respuesta', 'Acciones']}>
        {deliveries.map((delivery) => (
          <tr key={delivery.id}>
            <td className={CELL}>{whenText(delivery.created_at)}</td>
            <td className={CELL}>{delivery.event_type}</td>
            <td className={CELL}>{hostOf(delivery.url)}</td>
            <td className={`${CELL} tabular-nums`}>{delivery.attempt} / 5</td>
            <td className={CELL}>
              {[delivery.status_code, DELIVERY_STATUS[delivery.status]].filter(Boolean).join(' · ')}
            </td>
            <td className={CELL}>
              {delivery.status === 'failed' && (
                <button
                  type="button"
                  aria-label={`Reenviar ${delivery.event_type} a ${hostOf(delivery.url)}`}
                  disabled={saving}
                  onClick={() => resend(delivery.id)}
                  className={SECONDARY}
                >
                  Reenviar
                </button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
    </>
  )
}

/** "Webhooks": the signed notices the bar sends to other systems. */
export function WebhooksTab() {
  return (
    <>
      <Card id="webhooks" title="Webhooks salientes" load={loadWebhooks} forbidden={FORBIDDEN}>
        {(webhooks) => <Webhooks initial={webhooks} />}
      </Card>
      <Card id="entregas" title="Registro de entregas" load={loadDeliveries} forbidden={FORBIDDEN}>
        {(deliveries) => <Deliveries initial={deliveries} />}
      </Card>
      <p className="[font:var(--text-small)]">
        Cada envío lleva la cabecera{' '}
        <code className="break-all">X-BarPraza-Signature: t=…, v1=HMAC-SHA256</code>. Si falla, se
        repite hasta 5 veces con espera creciente.
      </p>
    </>
  )
}
