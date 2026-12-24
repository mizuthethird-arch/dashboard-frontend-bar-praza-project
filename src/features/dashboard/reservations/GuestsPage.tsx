import { useState } from 'react'
import { GUESTS_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { whenLabel } from '../content/format'
import { INPUT, LABEL, SECONDARY, useSave } from '../hours/parts'
import { Loaded } from '../Loaded'
import { SectionPage } from '../sections/SectionPage'
import { CELL, Table } from '../Table'
import { Tag } from '../Tag'
import { timeOf } from '../timeclock/format'
import { useResource } from '../use-resource'
import {
  loadBarEvents,
  loadGuests,
  loadWaitlist,
  notifyWaitlist,
  type BarEvent,
  type Waiting,
} from './reservations-api'
import { ReservationTabs } from './ReservationTabs'

const FORBIDDEN = 'No tienes permiso para ver las listas.'
const CHANNELS: Record<Waiting['channel'], string> = { push: 'App', sms: 'SMS', email: 'Email' }

function Guests({ event }: { event: BarEvent }) {
  const resource = useResource(() => loadGuests(event.id), event.id)
  return (
    <Loaded resource={resource} forbidden={FORBIDDEN}>
      {({ going, items }) => (
        <>
          <p className="[font:var(--text-subheading)]">
            {event.capacity === null
              ? `${going} asistentes`
              : `${going} asistentes de ${event.capacity}`}
          </p>
          {items.length === 0 ? (
            <p>Todavía no se ha apuntado nadie.</p>
          ) : (
            <>
              <a
                href={`/api/v1/events/${encodeURIComponent(event.id)}/rsvps?format=csv`}
                download
                className={`${SECONDARY} self-start`}
              >
                Descargar CSV
              </a>
              <Table label="Asistentes" headings={['Cliente', 'Personas', 'Respondió']}>
                {items.map((guest) => (
                  <tr key={guest.id}>
                    <td className={`${CELL} font-bold`}>{guest.name}</td>
                    <td className={`${CELL} tabular-nums`}>{guest.party_size}</td>
                    <td className={CELL}>{whenLabel(guest.created_at)}</td>
                  </tr>
                ))}
              </Table>
            </>
          )}
        </>
      )}
    </Loaded>
  )
}

function Events({ events }: { events: BarEvent[] }) {
  const [id, setId] = useState('')
  const open = events.filter((event) => event.rsvp_enabled)
  const event = open.find((candidate) => candidate.id === id) ?? open.at(0)
  if (!event) return <p>No hay eventos próximos con «¿Vienes?». Actívalo en Agenda.</p>
  return (
    <>
      <label className={LABEL}>
        Evento
        <select
          value={event.id}
          onChange={(change) => setId(change.target.value)}
          className={INPUT}
        >
          {open.map((option) => (
            <option key={option.id} value={option.id}>
              {`${option.title} · ${whenLabel(option.starts_at)}`}
            </option>
          ))}
        </select>
      </label>
      <Guests event={event} />
    </>
  )
}

function toldText({ notified, failed }: { notified: number; failed: number }): string {
  const told = `Avisados: ${notified}.`
  return failed > 0 ? `${told} No se pudo avisar a ${failed}.` : told
}

function WaitlistBlock() {
  const resource = useResource(loadWaitlist)
  const [told, setTold] = useState('')
  const { saving, status, run } = useSave()
  const notifyAll = () => {
    setTold('')
    void run(async () => {
      setTold(toldText(await notifyWaitlist()))
      resource.reload()
    })
  }
  return (
    <Block
      id="waitlist"
      title="Lista de espera"
      action={
        <button
          type="button"
          disabled={saving || !resource.data?.waiting}
          onClick={notifyAll}
          className={SECONDARY}
        >
          Avisar a todos ahora
        </button>
      }
    >
      <p className="[font:var(--text-small)]">
        Quien espera recibe un solo aviso al volver los pedidos online.
      </p>
      {status}
      {told && <p role="status">{told}</p>}
      <Loaded resource={resource} forbidden={FORBIDDEN}>
        {({ items }) =>
          items.length === 0 ? (
            <p>No espera nadie.</p>
          ) : (
            <Table label="Lista de espera" headings={['Cliente', 'Por', 'Desde', 'Aviso']}>
              {items.map((entry) => (
                <tr key={entry.id}>
                  <td className={`${CELL} font-bold`}>{entry.contact}</td>
                  <td className={CELL}>{CHANNELS[entry.channel]}</td>
                  <td className={CELL}>{whenLabel(entry.created_at)}</td>
                  <td className={CELL}>
                    {entry.notified_at ? (
                      <Tag tone="ok">{`Avisado ${timeOf(entry.notified_at)}`}</Tag>
                    ) : (
                      <Tag tone="warn">Esperando</Tag>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )
        }
      </Loaded>
    </Block>
  )
}

/** "Eventos y lista de espera": who comes to each event, and who waits for the orders to open again. */
export function GuestsPage() {
  const events = useResource(loadBarEvents)
  return (
    <SectionPage
      route={GUESTS_ROUTE}
      needs="reservations.manage"
      caption="Reservas · asistencia a eventos y avisos de reapertura"
      title="Eventos y lista de espera"
      tabs={<ReservationTabs current={GUESTS_ROUTE} />}
    >
      <Block id="guests" title="Asistencia a eventos">
        <Loaded resource={events} forbidden={FORBIDDEN}>
          {(list) => <Events events={list} />}
        </Loaded>
      </Block>
      <WaitlistBlock />
    </SectionPage>
  )
}
