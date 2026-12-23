import { useState } from 'react'
import { useSave } from '../dashboard/hours/parts'
import { useFlags } from '../dashboard/use-flags'
import { acceptDraft, askForDraft, type DraftRequest, type TextDraft } from './text-drafts-api'
import { BUTTON, BUTTON_PRIMARY, CARD, CARD_TITLE, FIELD, INPUT, NOTE_TEXT } from './ui'

const CHOICES: { label: string; request: Omit<DraftRequest, 'product_id'> }[] = [
  { label: 'Descripción en español', request: { kind: 'description' } },
  { label: 'Traducción al gallego', request: { kind: 'translation', locale: 'gl' } },
  { label: 'Traducción al inglés', request: { kind: 'translation', locale: 'en' } },
  { label: 'Traducción al portugués', request: { kind: 'translation', locale: 'pt' } },
  { label: 'Texto para redes', request: { kind: 'caption' } },
  { label: 'Nota de preparación', request: { kind: 'prep_note' } },
]

const inMenu = (draft: TextDraft) => draft.kind === 'description' || draft.kind === 'translation'

/** Proposes a text for a saved dish. The menu changes only when the person accepts it. */
export function TextDraftCard({
  productId,
  onAccepted,
}: {
  productId: string
  onAccepted: (draft: TextDraft) => void
}) {
  const isOn = useFlags()
  const [choice, setChoice] = useState(0)
  const [draft, setDraft] = useState<TextDraft | null>(null)
  const { saving, status, run } = useSave()

  if (!isOn('intel.ai_drafts')) return null

  const ask = () =>
    void run(async () =>
      setDraft(await askForDraft({ ...CHOICES[choice].request, product_id: productId })),
    )

  const accept = ({ id, text }: TextDraft) =>
    void run(
      async () => {
        const accepted = await acceptDraft(id, text.trim())
        onAccepted(accepted)
        setDraft(null)
      },
      draft && inMenu(draft) ? 'Texto guardado en la carta.' : 'Texto aceptado.',
    )

  return (
    <section className={CARD} aria-labelledby="dish-drafts">
      <h2 id="dish-drafts" className={CARD_TITLE}>
        Textos propuestos
      </h2>
      <p className={NOTE_TEXT}>
        Se parte del texto guardado del plato. Nada cambia en la carta hasta que lo aceptas.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className={FIELD}>
          Qué texto
          <select
            className={INPUT}
            value={choice}
            onChange={(change) => {
              setChoice(Number(change.target.value))
              setDraft(null)
            }}
          >
            {CHOICES.map(({ label }, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={BUTTON} disabled={saving} onClick={ask}>
          Proponer texto
        </button>
      </div>
      {draft && (
        <>
          <label className={FIELD}>
            Texto propuesto
            <textarea
              className={`${INPUT} min-h-24 py-3`}
              maxLength={500}
              value={draft.text}
              onChange={(change) => setDraft({ ...draft, text: change.target.value })}
            />
          </label>
          {!inMenu(draft) && (
            <p className={NOTE_TEXT}>Este texto no va a la carta: cópialo donde lo necesites.</p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={BUTTON_PRIMARY}
              disabled={saving || draft.text.trim() === ''}
              onClick={() => accept(draft)}
            >
              Aceptar texto
            </button>
            <button type="button" className={BUTTON} onClick={() => setDraft(null)}>
              Descartar texto
            </button>
          </div>
        </>
      )}
      {status}
    </section>
  )
}
