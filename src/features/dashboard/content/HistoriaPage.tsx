import { useContext, useState } from 'react'
import { HISTORIA_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Card, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { loadPage, savePage, type Locale, type PageVersion } from './content-api'
import { Markdown } from './markdown'

const SLUG = 'historia'
const LOCALES: { locale: Locale; name: string }[] = [
  { locale: 'es', name: 'Español' },
  { locale: 'gl', name: 'Galego' },
]

const textOf = (versions: PageVersion[], locale: Locale) =>
  versions.find((version) => version.locale === locale)?.draft_md ?? ''

const unpublished = (versions: PageVersion[], locale: Locale) => {
  const version = versions.find((item) => item.locale === locale)
  return version !== undefined && version.draft_md !== version.published_md
}

function Editor({ initial }: { initial: PageVersion[] }) {
  const [versions, setVersions] = useState(initial)
  const [locale, setLocale] = useState<Locale>('es')
  const [texts, setTexts] = useState<Record<Locale, string>>({
    es: textOf(initial, 'es'),
    gl: textOf(initial, 'gl'),
  })
  const { saving, status, run } = useSave()
  const text = texts[locale]
  const name = LOCALES.find((item) => item.locale === locale)?.name

  const send = (publish: boolean) =>
    void run(
      async () => setVersions(await savePage(SLUG, { locale, body_md: text, publish })),
      publish ? `Historia publicada. Versión en ${name} visible en la web.` : 'Borrador guardado.',
    )

  return (
    <>
      <div role="tablist" aria-label="Idioma" className="flex flex-wrap gap-2">
        {LOCALES.map((item) => (
          <button
            key={item.locale}
            type="button"
            role="tab"
            aria-selected={locale === item.locale}
            onClick={() => setLocale(item.locale)}
            className={`min-h-11 border-2 border-ink px-3 ${locale === item.locale ? 'bg-ink text-paper' : 'bg-paper text-ink'}`}
          >
            {item.name}
            {unpublished(versions, item.locale) ? ' · sin publicar' : ''}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1">
          <label className={LABEL}>
            Texto (Markdown)
            <textarea
              value={text}
              maxLength={20000}
              rows={16}
              onChange={(change) => setTexts({ ...texts, [locale]: change.target.value })}
              className={`${INPUT} py-2`}
            />
          </label>
          <p className="[font:var(--text-small)]">Admite **negrita**, listas y enlaces.</p>
        </div>
        <section
          aria-label="Vista previa"
          className="flex flex-col gap-2 border-2 border-ink bg-paper p-4"
        >
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            Vista previa
          </p>
          <Markdown text={text} />
        </section>
      </div>
      {status}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setTexts({ ...texts, [locale]: textOf(versions, locale) })}
          className={SECONDARY}
        >
          Descartar
        </button>
        <button type="button" disabled={saving} onClick={() => send(false)} className={SECONDARY}>
          Guardar borrador
        </button>
        <button type="button" disabled={saving} onClick={() => send(true)} className={PRIMARY}>
          Publicar cambios
        </button>
      </div>
    </>
  )
}

/** "Página Historia": the story of the bar in es and gl, edited as Markdown with a preview. */
export function HistoriaPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())

  return (
    <StaffShell current={HISTORIA_ROUTE} me={me} compact={compact} needs="content.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            Contenido · /historia
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Página Historia
          </h1>
        </div>
        <Card
          id="historia"
          title="Texto de la página"
          load={() => loadPage(SLUG)}
          forbidden="No tienes permiso para editar la historia."
        >
          {(versions) => <Editor initial={versions} />}
        </Card>
      </main>
    </StaffShell>
  )
}
