import { useContext, useState } from 'react'
import { ANNOUNCEMENTS_ROUTE } from '../../auth/routes'
import { SWITCH } from '../../catalog/ui'
import { DashboardServices } from '../api/services'
import { Card, CHECK, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { Archived } from './Archived'
import {
  archiveAnnouncement,
  createAnnouncement,
  loadAnnouncements,
  loadArchivedAnnouncements,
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
  onArchive,
}: {
  item: Announcement
  onChange: (changed: Announcement) => void
  onArchive: () => Promise<void>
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
      <div className="flex items-start gap-3 max-md:flex-wrap">
        <button
          type="button"
          role="switch"
          aria-checked={item.active}
          aria-label={`Visible en la web: ${item.text_es}`}
          disabled={saving}
          onClick={toggle}
          className={SWITCH}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1 max-md:basis-3/5">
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
          aria-label={`Archivar: ${item.text_es}`}
          onClick={() => setConfirming(true)}
          className={`${SECONDARY} ml-auto`}
        >
          Archivar
        </button>
      </div>
      {status}
      {confirming && (
        <div
          role="alertdialog"
          aria-label={`¿Archivar «${item.text_es}»?`}
          className="flex flex-col gap-3 border-2 border-ink bg-paper p-4"
        >
          <p className="[font:var(--text-subheading)]">¿Archivar «{item.text_es}»?</p>
          <p className="[font:var(--text-small)]">
            Deja de verse en la web. El anuncio se guarda en archivados.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setConfirming(false)} className={SECONDARY}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void run(onArchive)}
              className={PRIMARY}
            >
              Archivar anuncio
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
  const [archivedCount, setArchivedCount] = useState(0)

  const replace = (changed: Announcement) =>
    setItems(items.map((item) => (item.id === changed.id ? changed : item)))
  const archive = async (id: string) => {
    await archiveAnnouncement(id)
    setItems(items.filter((item) => item.id !== id))
    setNotice('Anuncio archivado.')
    setArchivedCount(archivedCount + 1)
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
            <Row key={item.id} item={item} onChange={replace} onArchive={() => archive(item.id)} />
          ))}
        </ul>
      )}
      <Archived
        load={loadArchivedAnnouncements}
        textOf={(item) => item.text_es}
        version={archivedCount}
      />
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
