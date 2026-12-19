import { useState } from 'react'
import { CHECK, INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import {
  CATEGORIES,
  CATEGORY_LABELS,
  EMPTY_EVENT,
  IMAGE_TYPES,
  imageProblem,
  uploadImage,
  type AgendaEvent,
  type Category,
  type EventInput,
  type EventStatus,
} from './content-api'
import { fromLocalInput, toLocalInput } from './format'

type Draft = {
  title: string
  category: Category
  description: string
  starts: string
  ends: string
  location: string
  capacity: string
  image: string
  featured: boolean
  rsvp: boolean
  publishAt: string
}

function draftOf(event: EventInput): Draft {
  return {
    title: event.title,
    category: event.category,
    description: event.description,
    starts: toLocalInput(event.starts_at || null),
    ends: toLocalInput(event.ends_at),
    location: event.location ?? '',
    capacity: event.capacity === null ? '' : String(event.capacity),
    image: event.image_url ?? '',
    featured: event.featured,
    rsvp: event.rsvp_enabled,
    publishAt: toLocalInput(event.publish_at),
  }
}

/** The reason the form cannot be sent, or the event to send. */
function readDraft(draft: Draft, status: EventStatus): string | EventInput {
  if (!draft.title.trim()) return 'Pon un título.'
  if (!draft.starts) return 'Elige cuándo empieza.'
  if (draft.ends && draft.ends <= draft.starts) return 'El final tiene que ser después del inicio.'
  if (status === 'scheduled' && !draft.publishAt) return 'Elige cuándo se publica.'
  const capacity = draft.capacity.trim() === '' ? null : Number(draft.capacity)
  if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1)) {
    return 'El aforo es un número entero mayor que cero.'
  }
  return {
    title: draft.title.trim(),
    category: draft.category,
    description: draft.description,
    starts_at: String(fromLocalInput(draft.starts)),
    ends_at: fromLocalInput(draft.ends),
    location: draft.location.trim() || null,
    capacity,
    image_url: draft.image || null,
    featured: draft.featured,
    rsvp_enabled: draft.rsvp,
    status,
    publish_at: status === 'scheduled' ? fromLocalInput(draft.publishAt) : null,
  }
}

/** Create or edit one event. Saves as draft, schedules or publishes; deleting asks first. */
export function EventForm({
  event,
  saving,
  onSave,
  onCancel,
  onDelete,
}: {
  event: AgendaEvent | null
  saving: boolean
  onSave: (input: EventInput) => void
  onCancel: () => void
  onDelete: () => void
}) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(event ?? EMPTY_EVENT))
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [uploading, setUploading] = useState(false)
  const set = (next: Partial<Draft>) => setDraft({ ...draft, ...next })

  const send = (status: EventStatus) => {
    const result = readDraft(draft, status)
    if (typeof result === 'string') return setProblem(result)
    setProblem('')
    onSave(result)
  }

  const onImage = async (file: File | undefined) => {
    if (file === undefined) return
    const reason = imageProblem(file)
    if (reason !== null) return setProblem(reason)
    setProblem('')
    setUploading(true)
    try {
      set({ image: await uploadImage(file) })
    } catch {
      setProblem('No se pudo subir la imagen. Prueba otra vez.')
    }
    setUploading(false)
  }

  return (
    <form
      aria-label={event ? 'Editar evento' : 'Crear evento'}
      onSubmit={(submit) => submit.preventDefault()}
      className="flex flex-col gap-3"
    >
      <label className={LABEL}>
        Título
        <input
          value={draft.title}
          maxLength={120}
          onChange={(change) => set({ title: change.target.value })}
          className={INPUT}
        />
      </label>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="[font:var(--text-small)]">Categoría</legend>
        {CATEGORIES.map((category) => (
          <label key={category} className={CHECK}>
            <input
              type="radio"
              name="category"
              checked={draft.category === category}
              onChange={() => set({ category })}
            />
            {CATEGORY_LABELS[category]}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={LABEL}>
          Empieza
          <input
            type="datetime-local"
            value={draft.starts}
            onChange={(change) => set({ starts: change.target.value })}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Termina (opcional)
          <input
            type="datetime-local"
            value={draft.ends}
            onChange={(change) => set({ ends: change.target.value })}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Lugar (opcional)
          <input
            value={draft.location}
            maxLength={80}
            onChange={(change) => set({ location: change.target.value })}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Aforo (opcional)
          <input
            inputMode="numeric"
            value={draft.capacity}
            onChange={(change) => set({ capacity: change.target.value })}
            className={INPUT}
          />
        </label>
      </div>
      <label className={LABEL}>
        Descripción
        <textarea
          value={draft.description}
          maxLength={2000}
          rows={4}
          onChange={(change) => set({ description: change.target.value })}
          className={`${INPUT} py-2`}
        />
      </label>
      <div className={LABEL}>
        {draft.image && (
          <img src={draft.image} alt="Imagen del evento" className="h-32 w-auto object-cover" />
        )}
        <label className={LABEL}>
          Imagen del evento (opcional)
          <input
            type="file"
            accept={IMAGE_TYPES.join(',')}
            disabled={uploading}
            onChange={(change) => void onImage(change.target.files?.[0])}
            className={INPUT}
          />
        </label>
        {uploading && <p className="[font:var(--text-small)]">Subiendo imagen…</p>}
        {draft.image && !uploading && (
          <button type="button" onClick={() => set({ image: '' })} className={SECONDARY}>
            Quitar imagen
          </button>
        )}
      </div>
      <label className={CHECK}>
        <input
          type="checkbox"
          checked={draft.featured}
          onChange={(change) => set({ featured: change.target.checked })}
        />
        Destacado en la portada
      </label>
      <label className={CHECK}>
        <input
          type="checkbox"
          checked={draft.rsvp}
          onChange={(change) => set({ rsvp: change.target.checked })}
        />
        Aceptar asistencia (RSVP)
      </label>
      <label className={LABEL}>
        Programar publicación (opcional)
        <input
          type="datetime-local"
          value={draft.publishAt}
          onChange={(change) => set({ publishAt: change.target.value })}
          className={INPUT}
        />
      </label>
      {event?.status === 'published' && (
        <p className="[font:var(--text-small)]">
          Fichero de calendario (.ics):{' '}
          <span className="break-all">/api/v1/events/{event.id}.ics</span>
        </p>
      )}
      {problem && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={saving || uploading}
          onClick={() => send('draft')}
          className={SECONDARY}
        >
          Guardar borrador
        </button>
        {draft.publishAt && (
          <button
            type="button"
            disabled={saving || uploading}
            onClick={() => send('scheduled')}
            className={SECONDARY}
          >
            Programar
          </button>
        )}
        <button
          type="button"
          disabled={saving || uploading}
          onClick={() => send('published')}
          className={PRIMARY}
        >
          Publicar
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancelar
        </button>
        {event && (
          <button type="button" onClick={() => setConfirming(true)} className={SECONDARY}>
            Eliminar
          </button>
        )}
      </div>
      {event && confirming && (
        <div
          role="alertdialog"
          aria-label={`¿Eliminar «${event.title}»?`}
          className="flex flex-col gap-3 border-2 border-ink bg-paper p-4"
        >
          <p className="[font:var(--text-subheading)]">¿Eliminar «{event.title}»?</p>
          <p className="[font:var(--text-small)]">
            Se quita de la agenda y de los calendarios suscritos.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setConfirming(false)} className={SECONDARY}>
              Cancelar
            </button>
            <button type="button" disabled={saving} onClick={onDelete} className={PRIMARY}>
              Eliminar evento
            </button>
          </div>
        </div>
      )}
    </form>
  )
}
