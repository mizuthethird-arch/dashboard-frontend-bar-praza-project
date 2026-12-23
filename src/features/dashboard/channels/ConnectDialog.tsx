import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { TeamDialog } from '../team/TeamDialog'
import { CHANNEL_NAMES, connectChannel, type Channel } from './channels-api'

const percent = (typed: string, max: number): number | null => {
  const value = Number(typed.replace(',', '.'))
  return typed.trim() !== '' && value >= 0 && value <= max ? value : null
}

/** Connects a delivery platform, or changes its key and its percentages. */
export function ConnectDialog({
  channel,
  onSaved,
  onClose,
}: {
  channel: Channel
  onSaved: (channel: Channel) => void
  onClose: () => void
}) {
  const isNew = channel.status === 'disconnected'
  const [store, setStore] = useState(channel.store_id ?? '')
  const [key, setKey] = useState('')
  const [commission, setCommission] = useState(String(channel.commission_pct ?? ''))
  const [markup, setMarkup] = useState(String(channel.markup_pct ?? '0'))
  const { saving, status, run, refuse } = useSave()
  const title = `${isNew ? 'Conectar' : 'Cambiar'} ${CHANNEL_NAMES[channel.id]}`

  const save = (event: FormEvent) => {
    event.preventDefault()
    const commissionPct = percent(commission, 60)
    const markupPct = percent(markup, 100)
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(store)) return refuse('Revisa el ID de restaurante.')
    if ((isNew || key) && key.length < 16) {
      return refuse('La clave de integración tiene 16 caracteres o más.')
    }
    if (commissionPct === null || markupPct === null) {
      return refuse('La comisión va de 0 a 60 % y el recargo de 0 a 100 %.')
    }
    void run(async () =>
      onSaved(
        await connectChannel(channel.id, {
          store_id: store,
          ...(key && { key }),
          commission_pct: commissionPct,
          markup_pct: markupPct,
        }),
      ),
    )
  }

  return (
    <TeamDialog label={title} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <h2 className="[font:var(--text-heading)]">{title}</h2>
        <label className={LABEL}>
          ID de restaurante
          <input
            value={store}
            maxLength={80}
            onChange={(change) => setStore(change.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Clave de integración
          <input
            type="password"
            autoComplete="off"
            value={key}
            maxLength={200}
            onChange={(change) => setKey(change.target.value)}
            className={INPUT}
          />
          <span>
            Se guarda cifrada; no se vuelve a mostrar.
            {!isNew && ' Déjala vacía para no cambiarla.'}
          </span>
        </label>
        <label className={LABEL}>
          Comisión de la plataforma (%)
          <input
            inputMode="decimal"
            value={commission}
            onChange={(change) => setCommission(change.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Recargo sobre precios de carta (%)
          <input
            inputMode="decimal"
            value={markup}
            onChange={(change) => setMarkup(change.target.value)}
            className={INPUT}
          />
        </label>
        {status}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            {isNew ? 'Conectar' : 'Guardar'}
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}
