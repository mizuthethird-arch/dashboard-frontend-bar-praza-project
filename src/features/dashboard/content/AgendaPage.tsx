import { useContext, useState } from 'react'
import { AGENDA_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Card, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import {
  CATEGORIES,
  CATEGORY_LABELS,
  createEvent,
  deleteEvent,
  loadEvents,
  STATUS_LABELS,
  STATUSES,
  updateEvent,
  type AgendaEvent,
  type Category,
  type EventInput,
  type EventStatus,
} from './content-api'
import { EventForm } from './EventForm'
import { whenLabel } from './format'
import { phoneCards } from '../phone-cards'

const HEADINGS = ['Evento', 'Cuándo', 'Portada', 'Estado'] as const

const DONE: Record<EventStatus, string> = {
  draft: 'Borrador guardado.',
  scheduled: 'Evento programado.',
  published: 'Evento publicado. Ya aparece en la agenda de la web.',
}

/** The public site, where published events show. Vite reads VITE_PUBLIC_SITE_URL at build time. */
const PUBLIC_SITE = import.meta.env.VITE_PUBLIC_SITE_URL ?? 'https://public.bp.localhost'

const CHIP = 'min-h-11 border-2 border-ink px-3 [font:var(--text-small)]'

function Chips<T extends string>({
  label,
  values,
  names,
  value,
  onChange,
}: {
  label: string
  values: readonly T[]
  names: Record<T, string>
  value: T | 'all'
  onChange: (next: T | 'all') => void
}) {
  const all = label === 'Categoría' ? 'Todas' : 'Todos'
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="[font:var(--text-small)]">{label}</span>
      {(['all', ...values] as (T | 'all')[]).map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={value === item}
          onClick={() => onChange(item)}
          className={`${CHIP} ${value === item ? 'bg-ink text-paper' : 'bg-paper text-ink'}`}
        >
          {item === 'all' ? all : names[item]}
        </button>
      ))}
    </div>
  )
}

function Agenda({ initial }: { initial: AgendaEvent[] }) {
  const [events, setEvents] = useState(initial)
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [status, setStatus] = useState<EventStatus | 'all'>('all')
  const [editing, setEditing] = useState<AgendaEvent | 'new' | null>(null)
  const { saving, status: notice, run } = useSave()

  const shown = events.filter(
    (event) =>
      (category === 'all' || event.category === category) &&
      (status === 'all' || event.status === status),
  )

  const save = (input: EventInput) => {
    const current = editing === 'new' ? null : editing
    void run(async () => {
      const saved = current ? await updateEvent(current.id, input) : await createEvent(input)
      const others = events.filter((event) => event.id !== saved.id)
      setEvents([saved, ...others].sort((a, b) => b.starts_at.localeCompare(a.starts_at)))
      setEditing(null)
    }, DONE[input.status])
  }

  const remove = (event: AgendaEvent) =>
    void run(async () => {
      await deleteEvent(event.id)
      setEvents(events.filter((other) => other.id !== event.id))
      setEditing(null)
    }, 'Evento eliminado.')

  if (editing !== null) {
    const event = editing === 'new' ? null : editing
    return (
      <>
        {notice}
        <EventForm
          key={event?.id ?? 'new'}
          event={event}
          saving={saving}
          onSave={save}
          onCancel={() => setEditing(null)}
          onDelete={() => event && remove(event)}
        />
      </>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a href={`${PUBLIC_SITE}/agenda`} target="_blank" rel="noopener" className={SECONDARY}>
          Ver en la web
        </a>
        <button type="button" onClick={() => setEditing('new')} className={PRIMARY}>
          Crear evento
        </button>
      </div>
      <Chips
        label="Categoría"
        values={CATEGORIES}
        names={CATEGORY_LABELS}
        value={category}
        onChange={setCategory}
      />
      <Chips
        label="Estado"
        values={STATUSES}
        names={STATUS_LABELS}
        value={status}
        onChange={setStatus}
      />
      {notice}
      {events.length === 0 ? (
        <div className="flex flex-col gap-2">
          <p className="[font:var(--text-subheading)]">La agenda está vacía</p>
          <p>Crea el próximo partido o concierto.</p>
        </div>
      ) : shown.length === 0 ? (
        <p>No hay eventos con estos filtros.</p>
      ) : (
        <div className="overflow-x-auto">
          <table
            {...phoneCards(HEADINGS)}
            className="w-full min-w-[36rem] text-left [font:var(--text-small)]"
          >
            <thead>
              <tr className="border-b-2 border-ink">
                <th className="py-2">Evento</th>
                <th className="py-2">Cuándo</th>
                <th className="py-2">Portada</th>
                <th className="py-2">Estado</th>
                <th className="py-2">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((event) => (
                <tr key={event.id} className="border-b border-ink">
                  <td className="py-2">
                    <span className="[font:var(--text-price)]">{event.title}</span>
                    <br />
                    {CATEGORY_LABELS[event.category]}
                  </td>
                  <td className="py-2">{whenLabel(event.starts_at)}</td>
                  <td className="py-2">{event.featured ? 'Destacado' : '—'}</td>
                  <td className="py-2">
                    {STATUS_LABELS[event.status]}
                    {event.status === 'scheduled' && event.publish_at && (
                      <span className="block">Se publica {whenLabel(event.publish_at)}</span>
                    )}
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      aria-label={`Editar ${event.title}`}
                      onClick={() => setEditing(event)}
                      className={SECONDARY}
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

/** "Agenda": the bar's events, shown on the public site's Agenda once published. */
export function AgendaPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())

  return (
    <StaffShell current={AGENDA_ROUTE} me={me} compact={compact} needs="content.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            Contenido · se muestra en la web en «Agenda»
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Agenda
          </h1>
        </div>
        <Card
          id="eventos"
          title="Eventos"
          load={loadEvents}
          forbidden="No tienes permiso para ver la agenda."
        >
          {(events) => <Agenda initial={events} />}
        </Card>
      </main>
    </StaffShell>
  )
}
