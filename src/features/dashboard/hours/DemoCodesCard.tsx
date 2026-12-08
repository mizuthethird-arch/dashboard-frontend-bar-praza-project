import { useState } from 'react'
import { momentText } from './format'
import { createCode, loadCodes, type DemoCode } from './hours-api'
import { Card, INPUT, LABEL, PRIMARY, useSave } from './parts'

const EMPTY = { label: '', maxUses: '', expires: '' }

const FIELDS = [
  { key: 'label', label: 'Etiqueta', input: { maxLength: 40 } },
  { key: 'maxUses', label: 'Usos máximos', input: { type: 'number', min: 1, max: 10000 } },
  { key: 'expires', label: 'Caduca el', input: { type: 'date' } },
] as const

function usage({ uses, max_uses: max, expires_at: expires }: DemoCode): string {
  const limit = max === null ? ', sin límite' : ` de ${max}`
  const end = expires ? `caduca ${momentText(expires)}` : 'no caduca'
  return `${uses} ${uses === 1 ? 'uso' : 'usos'}${limit} · ${end}`
}

function Codes({ codes, reload }: { codes: DemoCode[]; reload: () => void }) {
  const [form, setForm] = useState(EMPTY)
  const [created, setCreated] = useState('')
  const { saving, status, run } = useSave()

  const create = () =>
    void run(async () => {
      setCreated(
        await createCode({
          label: form.label.trim() || null,
          max_uses: Number(form.maxUses) || null,
          expires_at: form.expires ? new Date(`${form.expires}T23:59:59`).toISOString() : null,
        }),
      )
      setForm(EMPTY)
      reload()
    })

  return (
    <>
      {created && (
        <p role="status" className="border-2 border-ink bg-paper p-3 break-all">
          Código nuevo: <strong className="[font:var(--text-price)]">{created}</strong>. Apúntalo,
          no se volverá a mostrar.
        </p>
      )}
      {codes.length === 0 && <p>Todavía no hay códigos.</p>}
      <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
        {codes.map((code) => (
          <li key={code.id} className="border-b border-ink pb-2 break-words">
            <p className="[font:var(--text-price)]">{code.label ?? 'Sin etiqueta'}</p>
            <p className="[font:var(--text-small)] text-ink-muted">{usage(code)}</p>
          </li>
        ))}
      </ul>
      {FIELDS.map((field) => (
        <label key={field.key} className={LABEL}>
          {field.label}
          <input
            {...field.input}
            value={form[field.key]}
            onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
            className={INPUT}
          />
        </label>
      ))}
      {status}
      <button type="button" disabled={saving} onClick={create} className={PRIMARY}>
        Crear código
      </button>
    </>
  )
}

export function DemoCodesCard() {
  return (
    <Card
      id="codigos"
      title="Códigos de demostración"
      load={loadCodes}
      forbidden="No tienes permiso para ver los códigos."
    >
      {(codes, resource) => <Codes codes={codes} reload={resource.reload} />}
    </Card>
  )
}
