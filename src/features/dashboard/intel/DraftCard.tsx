import { useState } from 'react'
import { Block } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { Tag } from '../Tag'
import { acceptDraft, rejectDraft, type DraftKind, type TextDraft } from './drafts-api'

const KIND_NAMES: Record<DraftKind, string> = {
  description: 'Descripción',
  translation: 'Traducción',
  caption: 'Texto para Instagram',
  prep_note: 'Nota de preparación',
}

const inMenu = ({ kind }: TextDraft) => kind === 'description' || kind === 'translation'

const kindName = ({ kind, locale }: TextDraft) =>
  kind === 'translation' ? `${KIND_NAMES[kind]} (${locale})` : KIND_NAMES[kind]

const timeFormat = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/** The words of the notice after a text is accepted: where it went. */
export const acceptedNotice = (draft: TextDraft) => ({
  title: `${kindName(draft)}: aceptado`,
  text: inMenu(draft)
    ? `Se ha guardado en ${draft.product_name} (${draft.locale}).`
    : 'Este texto no va a la carta: cópialo donde lo necesites.',
})

function Decision({ draft }: { draft: TextDraft }) {
  if (draft.status === 'accepted') {
    return <Tag tone="ok">{`Aceptado por ${draft.decided_by_name ?? 'Personal'}`}</Tag>
  }
  return (
    <Tag tone="late">
      {draft.reject_reason ? `Rechazado · ${draft.reject_reason}` : 'Rechazado'}
    </Tag>
  )
}

/** One text of the history. An open one waits for the owner to accept, edit or reject it. */
export function DraftCard({
  draft,
  onDecided,
}: {
  draft: TextDraft
  onDecided: (draft: TextDraft) => void
}) {
  const [mode, setMode] = useState<'read' | 'edit' | 'reject'>('read')
  const [text, setText] = useState(draft.text)
  const [reason, setReason] = useState('')
  const { saving, status, run } = useSave()

  const accept = () => void run(async () => onDecided(await acceptDraft(draft.id, text.trim())))
  const reject = () => void run(async () => onDecided(await rejectDraft(draft.id, reason.trim())))

  return (
    <Block id={`texto-${draft.id}`} title={`${kindName(draft)} · ${draft.product_name}`}>
      {mode === 'edit' ? (
        <label className={LABEL}>
          Texto
          <textarea
            rows={4}
            maxLength={500}
            value={text}
            onChange={(change) => setText(change.target.value)}
            className={`${INPUT} py-2`}
          />
        </label>
      ) : (
        <p className="break-words">{`«${text}»`}</p>
      )}
      {mode === 'reject' && (
        <label className={LABEL}>
          Motivo (opcional)
          <input
            maxLength={200}
            value={reason}
            onChange={(change) => setReason(change.target.value)}
            className={INPUT}
          />
        </label>
      )}
      {status}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <time
          dateTime={draft.created_at}
          className="mr-auto [font:var(--text-small)] text-ink-muted"
        >
          {timeFormat.format(new Date(draft.created_at))}
        </time>
        {draft.status !== 'draft' ? (
          <Decision draft={draft} />
        ) : mode === 'reject' ? (
          <>
            <button type="button" onClick={() => setMode('read')} className={SECONDARY}>
              Volver
            </button>
            <button type="button" disabled={saving} onClick={reject} className={PRIMARY}>
              Rechazar texto
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setMode('reject')} className={SECONDARY}>
              Rechazar
            </button>
            {mode === 'read' && (
              <button type="button" onClick={() => setMode('edit')} className={SECONDARY}>
                Editar
              </button>
            )}
            <button
              type="button"
              disabled={saving || text.trim() === ''}
              onClick={accept}
              className={PRIMARY}
            >
              Aceptar
            </button>
          </>
        )}
      </div>
    </Block>
  )
}
