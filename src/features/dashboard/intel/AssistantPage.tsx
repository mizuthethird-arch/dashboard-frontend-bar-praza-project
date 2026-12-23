import { useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { ASSISTANT_ROUTE, LOGIN_ROUTE } from '../../auth/routes'
import { loadCarta, type CartaDish } from '../../catalog/carta-api'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, PRIMARY, useSave } from '../hours/parts'
import { NoticeToast } from '../NoticeToast'
import { SectionPage } from '../sections/SectionPage'
import { useResource } from '../use-resource'
import { acceptedNotice, DraftCard } from './DraftCard'
import {
  askForDraft,
  loadDrafts,
  type DraftRequest,
  type DraftTone,
  type TextDraft,
} from './drafts-api'
import { IntelTabs } from './IntelTabs'

const FORBIDDEN = 'No tienes permiso para ver los textos.'

const CHOICES: { label: string; request: Pick<DraftRequest, 'kind' | 'locale'> }[] = [
  { label: 'Descripción de plato', request: { kind: 'description' } },
  { label: 'Traducción al gallego', request: { kind: 'translation', locale: 'gl' } },
  { label: 'Traducción al inglés', request: { kind: 'translation', locale: 'en' } },
  { label: 'Traducción al portugués', request: { kind: 'translation', locale: 'pt' } },
  { label: 'Texto para Instagram', request: { kind: 'caption' } },
  { label: 'Nota de preparación', request: { kind: 'prep_note' } },
]

function RequestForm({
  dishes,
  onDraft,
}: {
  dishes: CartaDish[]
  onDraft: (draft: TextDraft) => void
}) {
  const [params] = useSearchParams()
  const asked = dishes.find((dish) => dish.id === params.get('plato'))
  const [choice, setChoice] = useState(0)
  const [dishId, setDishId] = useState((asked ?? dishes[0]).id)
  const [tone, setTone] = useState<DraftTone>('friendly')
  const { saving, status, run } = useSave()

  const ask = (event: FormEvent) => {
    event.preventDefault()
    void run(async () =>
      onDraft(await askForDraft({ ...CHOICES[choice].request, product_id: dishId, tone })),
    )
  }

  return (
    <form aria-label="Pedir un borrador" onSubmit={ask} className="flex flex-col gap-4">
      <label className={LABEL}>
        Qué necesitas
        <select
          value={choice}
          onChange={(change) => setChoice(Number(change.target.value))}
          className={INPUT}
        >
          {CHOICES.map(({ label }, index) => (
            <option key={label} value={index}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        Plato
        <select
          value={dishId}
          onChange={(change) => setDishId(change.target.value)}
          className={INPUT}
        >
          {dishes.map((dish) => (
            <option key={dish.id} value={dish.id}>
              {dish.name}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        Tono
        <select
          value={tone}
          onChange={(change) => setTone(change.target.value as DraftTone)}
          className={INPUT}
        >
          <option value="friendly">Cercano, sin exagerar</option>
          <option value="formal">Formal</option>
        </select>
      </label>
      <button type="submit" disabled={saving} className={PRIMARY}>
        {saving ? 'Generando…' : 'Generar borrador'}
      </button>
      <p className="[font:var(--text-small)] text-ink-muted">
        Los alérgenos y precios nunca los cambia la IA.
      </p>
      {status}
    </form>
  )
}

/** "Asistente IA": asks for a text about a dish and keeps every one until the owner decides. */
export function AssistantPage() {
  const carta = useResource(loadCarta)
  const drafts = useResource(loadDrafts)
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(null)
  const all = drafts.data ?? []

  const decide = (decided: TextDraft) => {
    drafts.update(all.map((draft) => (draft.id === decided.id ? decided : draft)))
    if (decided.status === 'accepted') setNotice(acceptedNotice(decided))
  }

  if ((drafts.error ?? carta.error)?.kind === 'unauthorized') {
    return <Navigate to={LOGIN_ROUTE} replace />
  }

  return (
    <SectionPage
      route={ASSISTANT_ROUTE}
      needs="catalog.manage"
      caption="Inteligencia · borradores que tú apruebas · nada se publica solo"
      title="Asistente IA"
      tabs={<IntelTabs current={ASSISTANT_ROUTE} />}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_2fr]">
        <Block id="pedir" title="Pedir un borrador" busy={carta.loading}>
          {carta.data ? (
            carta.data.items.length === 0 ? (
              <p>Todavía no hay platos en la carta.</p>
            ) : (
              <RequestForm
                dishes={carta.data.items}
                onDraft={(draft) => drafts.update([draft, ...all])}
              />
            )
          ) : carta.error ? (
            <BlockFailure error={carta.error} forbidden={FORBIDDEN} onRetry={carta.reload} />
          ) : (
            <Skeleton lines={4} />
          )}
        </Block>
        <div className="flex min-w-0 flex-col gap-6">
          {drafts.data ? (
            all.length === 0 ? (
              <p>Todavía no has pedido ningún texto.</p>
            ) : (
              all.map((draft) => <DraftCard key={draft.id} draft={draft} onDecided={decide} />)
            )
          ) : drafts.error ? (
            <BlockFailure error={drafts.error} forbidden={FORBIDDEN} onRetry={drafts.reload} />
          ) : (
            <Skeleton lines={4} />
          )}
        </div>
      </div>
      {notice && <NoticeToast {...notice} onClose={() => setNotice(null)} />}
    </SectionPage>
  )
}
