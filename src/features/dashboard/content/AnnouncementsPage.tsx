import { useContext, useState } from 'react'
import { ANNOUNCEMENTS_ROUTE } from '../../auth/routes'
import { SWITCH } from '../../catalog/ui'
import { DashboardServices } from '../api/services'
import { Card, CHECK, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import {
  createAnnouncement,
  deleteAnnouncement,
  loadAnnouncements,
  switchAnnouncement,
  type Announcement,
} from './content-api'
import { fromLocalInput, whenLabel } from './format'
import { InstagramCard } from './InstagramCard'

const MAX_TEXT = 160

function NewAnnouncement({ onCreate }: { onCreate: (created: Announcement) => void }) {
  const [textEs, setTextEs] = useState('')
  const [textGl, setTextGl] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [active, setActive] = useState(false)
  const { saving, status, run } = useSave()
  const ready = textEs.trim() !== '' && textGl.trim() !== ''

  const create = () =>
    void run(async () => {
      const input = {
        text_es: textEs.trim(),
        text_gl: textGl.trim(),
        active,
        ends_at: fromLocalInput(endsAt),
      }
      onCreate(await createAnnouncement(input))
      setTextEs('')
      setTextGl('')
      setEndsAt('')
      setActive(false)
    }, 'Anuncio creado.')

  return (
    <form
      aria-label="Nuevo anuncio"
      className="flex flex-col gap-3"
      onSubmit={(submit) => {
        submit.preventDefault()
        create()
      }}
    >
      <div className="grid gap-3 xl:grid-cols-2">
        <label className={LABEL}>
          Texto en español
          <input
            value={textEs}
            maxLength={MAX_TEXT}
            onChange={(change) => setTextEs(change.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Texto en galego
          <input
            value={textGl}
            maxLength={MAX_TEXT}
            onChange={(change) => setTextGl(change.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Termina (opcional)
          <input
            type="datetime-local"
            value={endsAt}
            onChange={(change) => setEndsAt(change.target.value)}
            className={INPUT}
          />
        </label>
        <label className={CHECK}>
          <input
            type="checkbox"
            checked={active}
            onChange={(change) => setActive(change.target.checked)}
          />
          Mostrar ya en la web
        </label>
      </div>
      {status}
      <div>
        <button type="submit" disabled={saving || !ready} className={PRIMARY}>
          Crear anuncio
        </button>
      </div>
    </form>
  )
}

function Row({
  item,
  onChange,
  onDelete,
}: {
  item: Announcement
  onChange: (changed: Announcement) => void
  onDelete: () => Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const { saving, status, run } = useSave()

  const toggle = () =>
    void run(
      async () => onChange(await switchAnnouncement(item.id, !item.active)),
      item.active ? 'Anuncio oculto.' : 'Anuncio visible en la web.',
    )

  return (
    <li className="flex flex-col gap-2 border-2 border-ink bg-paper p-4">
      <div className="flex items-start gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={item.active}
          aria-label={`Visible en la web: ${item.text_es}`}
          disabled={saving}
          onClick={toggle}
          className={SWITCH}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="[font:var(--text-subheading)]">{item.text_es}</p>
          <p className="[font:var(--text-small)]" lang="gl">
            {item.text_gl}
          </p>
          <p className="[font:var(--text-small)]">
            {item.ends_at ? `Hasta ${whenLabel(item.ends_at)}` : 'Sin fecha de fin'}
          </p>
        </div>
        <button
          type="button"
          aria-label={`Eliminar: ${item.text_es}`}
          onClick={() => setConfirming(true)}
          className={SECONDARY}
        >
          Eliminar
        </button>
      </div>
      {status}
      {confirming && (
        <div
          role="alertdialog"
          aria-label={`¿Eliminar «${item.text_es}»?`}
          className="flex flex-col gap-3 border-2 border-ink bg-paper p-4"
        >
          <p className="[font:var(--text-subheading)]">¿Eliminar «{item.text_es}»?</p>
          <p className="[font:var(--text-small)]">
            Deja de verse en la web en español y en galego.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setConfirming(false)} className={SECONDARY}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void run(onDelete)}
              className={PRIMARY}
            >
              Eliminar anuncio
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

function Announcements({ initial }: { initial: Announcement[] }) {
  const [items, setItems] = useState(initial)
  const [notice, setNotice] = useState('')

  const replace = (changed: Announcement) =>
    setItems(items.map((item) => (item.id === changed.id ? changed : item)))
  const remove = async (id: string) => {
    await deleteAnnouncement(id)
    setItems(items.filter((item) => item.id !== id))
    setNotice('Anuncio eliminado.')
  }

  return (
    <div className="flex flex-col gap-5">
      <NewAnnouncement
        onCreate={(created) => {
          setNotice('')
          setItems([created, ...items])
        }}
      />
      {notice && (
        <p role="status" className="[font:var(--text-small)]">
          {notice}
        </p>
      )}
      {items.length === 0 ? (
        <p className="[font:var(--text-body)]">
          Aún no hay anuncios. Crea uno para avisar en la web.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <Row key={item.id} item={item} onChange={replace} onDelete={() => remove(item.id)} />
          ))}
        </ul>
      )}
    </div>
  )
}

/** "Anuncios": short notices shown on the public Inicio in es and gl, switched on and off here. */
export function AnnouncementsPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())

  return (
    <StaffShell current={ANNOUNCEMENTS_ROUTE} me={me} compact={compact} needs="content.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            Contenido · Inicio de la web
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Anuncios
          </h1>
        </div>
        <Card
          id="anuncios"
          title="Anuncios de la web"
          load={loadAnnouncements}
          forbidden="No tienes permiso para editar los anuncios."
        >
          {(items) => <Announcements initial={items} />}
        </Card>
        <InstagramCard />
      </main>
    </StaffShell>
  )
}
