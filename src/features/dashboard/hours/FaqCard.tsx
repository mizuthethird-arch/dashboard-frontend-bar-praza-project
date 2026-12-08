import { useState } from 'react'
import { loadFaqs, saveFaqs, type Faq } from './hours-api'
import { Card, CHECK, INPUT, PRIMARY, SECONDARY, useSave } from './parts'

const NEW_FAQ: Faq = { locale: 'es', question: '', answer: '', is_published: true }

type Row = Faq & { key: number }

function FaqRow({
  row,
  number,
  onChange,
  onUp,
  onRemove,
}: {
  row: Row
  number: number
  onChange: (next: Partial<Faq>) => void
  onUp: () => void
  onRemove: () => void
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-ink pb-4">
      <select
        aria-label={`Idioma ${number}`}
        value={row.locale}
        onChange={(event) => onChange({ locale: event.target.value as Faq['locale'] })}
        className={INPUT}
      >
        <option value="es">Castellano</option>
        <option value="gl">Galego</option>
      </select>
      <input
        aria-label={`Pregunta ${number}`}
        value={row.question}
        maxLength={300}
        onChange={(event) => onChange({ question: event.target.value })}
        className={INPUT}
      />
      <textarea
        aria-label={`Respuesta ${number}`}
        value={row.answer}
        maxLength={2000}
        rows={3}
        onChange={(event) => onChange({ answer: event.target.value })}
        className={`${INPUT} py-2`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className={CHECK}>
          <input
            type="checkbox"
            aria-label={`Publicada ${number}`}
            checked={row.is_published}
            onChange={(event) => onChange({ is_published: event.target.checked })}
          />
          Publicada
        </label>
        {number > 1 && (
          <button
            type="button"
            aria-label={`Subir pregunta ${number}`}
            onClick={onUp}
            className={SECONDARY}
          >
            Subir
          </button>
        )}
        <button
          type="button"
          aria-label={`Quitar pregunta ${number}`}
          onClick={onRemove}
          className={SECONDARY}
        >
          Quitar
        </button>
      </div>
    </div>
  )
}

function FaqForm({ initial }: { initial: Faq[] }) {
  const [rows, setRows] = useState<Row[]>(() => initial.map((faq, key) => ({ ...faq, key })))
  const { saving, status, run, refuse } = useSave()

  const add = () =>
    setRows([...rows, { ...NEW_FAQ, key: Math.max(-1, ...rows.map((row) => row.key)) + 1 }])

  const moveUp = (index: number) => {
    const next = [...rows]
    next.splice(index - 1, 2, rows[index], rows[index - 1])
    setRows(next)
  }

  const save = () => {
    if (rows.some((row) => !row.question.trim() || !row.answer.trim())) {
      return refuse('Cada entrada necesita pregunta y respuesta.')
    }
    const faqs = rows.map(({ locale, question, answer, is_published }) => ({
      locale,
      question,
      answer,
      is_published,
    }))
    void run(() => saveFaqs(faqs), 'Preguntas guardadas.')
  }

  return (
    <>
      {rows.length === 0 && <p>Todavía no hay preguntas.</p>}
      {rows.map((row, index) => (
        <FaqRow
          key={row.key}
          row={row}
          number={index + 1}
          onChange={(next) =>
            setRows(rows.map((old) => (old.key === row.key ? { ...old, ...next } : old)))
          }
          onUp={() => moveUp(index)}
          onRemove={() => setRows(rows.filter((other) => other.key !== row.key))}
        />
      ))}
      {status}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={add} className={SECONDARY}>
          Añadir pregunta
        </button>
        <button type="button" disabled={saving} onClick={save} className={PRIMARY}>
          Guardar preguntas
        </button>
      </div>
    </>
  )
}

export function FaqCard() {
  return (
    <Card
      id="preguntas"
      title="Preguntas frecuentes"
      load={loadFaqs}
      forbidden="No tienes permiso para ver las preguntas."
    >
      {(faqs) => <FaqForm initial={faqs} />}
    </Card>
  )
}
